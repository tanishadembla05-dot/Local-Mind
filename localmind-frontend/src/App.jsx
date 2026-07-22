import React, { useState, useRef, useEffect, useCallback } from 'react';
import { API_BASE } from '@/components/utils/constants';
import { playSound } from '@/components/utils/audio';

// Components
import { Header } from '@/components/layout/Header';
import { ChatTutor } from '@/components/tabs/ChatTutor';
import { Flashcards } from '@/components/tabs/Flashcards';
import { FeynmanMode } from '@/components/tabs/FeynmanMode';
import { StudyPlanner } from '@/components/tabs/StudyPlanner';
import { WeakTopicsModal } from '@/components/modals/WeakTopicsModal';
import { JargonTooltip } from '@/components/common/JargonTooltip';

// ==========================================
// 🔧 localStorage helpers
// ==========================================
const STORAGE_KEYS = {
  chatHistory: 'localmind_chatHistory',
  flashcards: 'localmind_flashcards',
  studyPlan: 'localmind_studyPlan',
};

function loadFromStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn(`[LocalMind] Failed to load ${key} from localStorage`, e);
  }
  return fallback;
}

function saveToStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn(`[LocalMind] Failed to save ${key} to localStorage`, e);
  }
}

// ==========================================
// 🚀 APP
// ==========================================
function App() {
  // --- Core UI State ---
  const [activeTab, setActiveTab] = useState('chat');
  const [uploadStatus, setUploadStatus] = useState(null);
  const [currentLanguage, setCurrentLanguage] = useState('English');
  const [documents, setDocuments] = useState([]);
  const [selectedDocs, setSelectedDocs] = useState([]);
  const [weakTopics, setWeakTopics] = useState([]);
  const [showWeakTopicsModal, setShowWeakTopicsModal] = useState(false);
  const [flaggedItems, setFlaggedItems] = useState(new Set());
  const [speakingMsgIndex, setSpeakingMsgIndex] = useState(null);
  const [isListeningChat, setIsListeningChat] = useState(false);
  const [isListeningFeynman, setIsListeningFeynman] = useState(false);
  const recognitionRef = useRef(null);

  // --- Chat Tutor State (persisted) ---
  const [question, setQuestion] = useState('');
  const [chatHistory, setChatHistory] = useState(() => loadFromStorage(STORAGE_KEYS.chatHistory, []));
  const [loading, setLoading] = useState(false);

  // --- Flashcard State (persisted) ---
  const [flashcards, setFlashcards] = useState(() => loadFromStorage(STORAGE_KEYS.flashcards, []));
  const [currentCard, setCurrentCard] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [generatingCards, setGeneratingCards] = useState(false);

  // --- Jargon Tooltip ---
  const [jargonTooltip, setJargonTooltip] = useState(null);

  // --- Feynman Mode State ---
  const [feynmanTopic, setFeynmanTopic] = useState('');
  const [feynmanLoading, setFeynmanLoading] = useState(false);
  const [feynmanChat, setFeynmanChat] = useState([{ sender: 'ai', text: "I am ready. Explain the core concept of your document to me in simple terms as if I were a 10-year-old student." }]);
  const [feynmanGrade, setFeynmanGrade] = useState(null);
  const [feynmanPersona, setFeynmanPersona] = useState('10-year-old');

  // --- Study Planner State (persisted) ---
  const [examDate, setExamDate] = useState('');
  const [studyPlan, setStudyPlan] = useState(() => loadFromStorage(STORAGE_KEYS.studyPlan, []));
  const [plannerLoading, setPlannerLoading] = useState(false);
  const [timeLeft, setTimeLeft] = useState(25 * 60);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [activeBlock, setActiveBlock] = useState(null);

  // ==========================================
  // 💾 localStorage Persistence Effects
  // ==========================================
  useEffect(() => { saveToStorage(STORAGE_KEYS.chatHistory, chatHistory); }, [chatHistory]);
  useEffect(() => { saveToStorage(STORAGE_KEYS.flashcards, flashcards); }, [flashcards]);
  useEffect(() => { saveToStorage(STORAGE_KEYS.studyPlan, studyPlan); }, [studyPlan]);

  // ==========================================
  // 🔄 Load documents on mount
  // ==========================================
  const refreshDocuments = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/documents`);
      const data = await res.json();
      setDocuments(data.documents || []);
    } catch (e) {
      console.error('Failed to fetch documents:', e);
    }
  }, []);

  useEffect(() => { refreshDocuments(); }, [refreshDocuments]);

  // ==========================================
  // ⏱️ Pomodoro Timer
  // ==========================================
  useEffect(() => {
    if (!isTimerRunning) return;
    const interval = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          setIsTimerRunning(false);
          playSound('timer');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isTimerRunning]);

  // ==========================================
  // 🗣️ Web Speech API — Text-to-Speech
  // ==========================================
  const speakText = useCallback((text, msgIndex = null) => {
    if (speakingMsgIndex === msgIndex && window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
      setSpeakingMsgIndex(null);
      return;
    }
    window.speechSynthesis.cancel();
    
    // Strip markdown formatting before speaking
    let cleanText = text
      .replace(/#{1,6}\s*/g, '')           // Remove heading markers (### etc)
      .replace(/\*\*(.+?)\*\*/g, '$1')     // Remove bold **text**
      .replace(/\*(.+?)\*/g, '$1')         // Remove italic *text*
      .replace(/__(.+?)__/g, '$1')         // Remove bold __text__
      .replace(/_(.+?)_/g, '$1')           // Remove italic _text_
      .replace(/`{1,3}[^`]*`{1,3}/g, (match) => match.replace(/`/g, ''))  // Remove code backticks
      .replace(/```[\s\S]*?```/g, '')      // Remove fenced code blocks entirely
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')  // [link text](url) → link text
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1') // ![alt](url) → alt
      .replace(/^\s*[-*+]\s+/gm, '')       // Remove list markers
      .replace(/^\s*\d+\.\s+/gm, '')       // Remove numbered list markers
      .replace(/^\s*>\s+/gm, '')           // Remove blockquote markers
      .replace(/---+/g, '')                // Remove horizontal rules
      .replace(/\n{2,}/g, '. ')            // Replace multiple newlines with pause
      .replace(/\n/g, ' ')                 // Replace single newlines with space
      .trim();
    
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 0.95;
    utterance.pitch = 1.0;
    utterance.onend = () => setSpeakingMsgIndex(null);
    utterance.onerror = () => setSpeakingMsgIndex(null);
    setSpeakingMsgIndex(msgIndex);
    window.speechSynthesis.speak(utterance);
  }, [speakingMsgIndex]);

  // ==========================================
  // 🎙️ Web Speech API — Speech-to-Text
  // ==========================================
  const toggleListening = useCallback((mode, setter) => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Speech recognition is not supported in this browser.');
      return;
    }

    // If already listening, stop
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
      if (mode === 'chat') setIsListeningChat(false);
      if (mode === 'feynman') setIsListeningFeynman(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = currentLanguage === 'Hindi' ? 'hi-IN' : currentLanguage === 'French' ? 'fr-FR' : currentLanguage === 'Spanish' ? 'es-ES' : currentLanguage === 'German' ? 'de-DE' : 'en-US';

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setter(prev => prev ? prev + ' ' + transcript : transcript);
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      if (mode === 'chat') setIsListeningChat(false);
      if (mode === 'feynman') setIsListeningFeynman(false);
    };
    recognition.onerror = () => {
      recognitionRef.current = null;
      if (mode === 'chat') setIsListeningChat(false);
      if (mode === 'feynman') setIsListeningFeynman(false);
    };

    recognitionRef.current = recognition;
    if (mode === 'chat') setIsListeningChat(true);
    if (mode === 'feynman') setIsListeningFeynman(true);
    recognition.start();
    playSound('click');
  }, [currentLanguage]);

  // ==========================================
  // 📤 File Upload Handler
  // ==========================================
  const handleFileUpload = useCallback(async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadStatus('Processing...');
    playSound('upload');

    const formData = new FormData();
    for (let i = 0; i < files.length; i++) {
      formData.append('files', files[i]);
    }

    try {
      const res = await fetch(`${API_BASE}/upload-pdfs`, { method: 'POST', body: formData });
      const data = await res.json();
      setUploadStatus('Ready');
      playSound('success');
      refreshDocuments();

      // Auto-select newly uploaded docs
      if (data.uploaded && data.uploaded.length > 0) {
        const newPaths = data.uploaded.map(u => u.file_path);
        setSelectedDocs(prev => [...new Set([...prev, ...newPaths])]);
      }
    } catch {
      setUploadStatus('Upload Failed');
      playSound('error');
    }

    // Reset input so re-uploading same file works
    e.target.value = '';
  }, [refreshDocuments]);

  // ==========================================
  // 🗑️ Delete Document
  // ==========================================
  const deleteDocument = useCallback(async (docId, docName) => {
    try {
      await fetch(`${API_BASE}/documents/${docId}`, { method: 'DELETE' });
      playSound('delete');
      setSelectedDocs(prev => prev.filter(n => n !== docName));
      refreshDocuments();
    } catch (e) {
      console.error('Delete failed:', e);
      playSound('error');
    }
  }, [refreshDocuments]);

  // ==========================================
  // 🚩 Flag Weak Topic
  // ==========================================
  const handleFlagWeakTopic = useCallback(async (topic, context, flagKey) => {
    if (flaggedItems.has(flagKey)) return;
    setFlaggedItems(prev => new Set(prev).add(flagKey));
    playSound('flag');

    try {
      await fetch(`${API_BASE}/log-weak-topic`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, context: context.substring(0, 300) })
      });
    } catch (e) {
      console.error('Failed to flag weak topic:', e);
    }
  }, [flaggedItems]);

  // ==========================================
  // 📖 Double-click Jargon Decoder (Dynamic AI Definition)
  // ==========================================
  const handleTextDoubleClick = useCallback(async (e) => {
    const selection = window.getSelection();
    const word = selection?.toString().trim();
    if (!word || word.length < 2 || word.length > 40 || word.includes(' ')) {
      setJargonTooltip(null);
      return;
    }

    const rect = selection.getRangeAt(0).getBoundingClientRect();
    setJargonTooltip({
      word,
      definition: `Decoding "${word}"...`,
      x: Math.min(rect.left, window.innerWidth - 300),
      y: rect.bottom + 8,
    });

    try {
      const res = await fetch(`${API_BASE}/define-term`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ term: word, target_files: selectedDocs })
      });
      const data = await res.json();
      setJargonTooltip(prev => prev && prev.word === word ? { ...prev, definition: data.definition } : prev);
    } catch {
      setJargonTooltip(prev => prev && prev.word === word ? { ...prev, definition: 'Definition unavailable offline.' } : prev);
    }

    // Auto-dismiss after 6 seconds
    setTimeout(() => setJargonTooltip(prev => prev && prev.word === word ? null : prev), 6000);
  }, [selectedDocs]);

  // ==========================================
  // 📋 Weak Topics Modal
  // ==========================================
  const openWeakTopicsModal = useCallback(async () => {
    playSound('click');
    try {
      const res = await fetch(`${API_BASE}/weak-topics`);
      const data = await res.json();
      setWeakTopics(data.topics || []);
    } catch (e) {
      console.error('Failed to fetch weak topics:', e);
    }
    setShowWeakTopicsModal(true);
  }, []);

  // ==========================================
  // 🧹 Clear All Persisted Data
  // ==========================================
  const handleClearHistory = useCallback(() => {
    setChatHistory([]);
    setFlashcards([]);
    setStudyPlan([]);
    setCurrentCard(0);
    setIsFlipped(false);
    setFeynmanChat([{ sender: 'ai', text: "I am ready. Explain the core concept of your document to me in simple terms as if I were a 10-year-old student." }]);
    setFeynmanGrade(null);
    Object.values(STORAGE_KEYS).forEach(key => localStorage.removeItem(key));
    playSound('delete');
  }, []);

  // Dismiss jargon tooltip on click outside
  useEffect(() => {
    const dismiss = () => setJargonTooltip(null);
    document.addEventListener('click', dismiss);
    return () => document.removeEventListener('click', dismiss);
  }, []);

  return (
    <div className="min-h-screen bg-[#F8F5FC] text-[#2E1065] flex flex-col items-center p-6 font-sans selection:bg-violet-200">
      <Header
        uploadStatus={uploadStatus}
        handleFileUpload={handleFileUpload}
        selectedDocs={selectedDocs}
        documents={documents}
        currentLanguage={currentLanguage}
        setCurrentLanguage={setCurrentLanguage}
        setSelectedDocs={setSelectedDocs}
        deleteDocument={deleteDocument}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenWeakTopics={openWeakTopicsModal}
      />

      {/* Clear History Ghost Button */}
      <div className="w-full max-w-3xl flex justify-end mb-2">
        <button
          onClick={handleClearHistory}
          className="text-[10px] font-bold text-violet-300 hover:text-red-500 uppercase tracking-widest transition-colors duration-200 px-2 py-1 rounded hover:bg-red-50"
          title="Clear all saved chat history, flashcards, and study plans from local storage"
        >
          ✕ Clear History
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'chat' && (
        <ChatTutor
          selectedDocs={selectedDocs}
          chatHistory={chatHistory}
          setChatHistory={setChatHistory}
          loading={loading}
          setLoading={setLoading}
          question={question}
          setQuestion={setQuestion}
          currentLanguage={currentLanguage}
          speakText={speakText}
          speakingMsgIndex={speakingMsgIndex}
          handleFlagWeakTopic={handleFlagWeakTopic}
          flaggedItems={flaggedItems}
          toggleListening={toggleListening}
          isListeningChat={isListeningChat}
          handleTextDoubleClick={handleTextDoubleClick}
        />
      )}

      {activeTab === 'flashcards' && (
        <Flashcards
          selectedDocs={selectedDocs}
          flashcards={flashcards}
          setFlashcards={setFlashcards}
          currentCard={currentCard}
          setCurrentCard={setCurrentCard}
          isFlipped={isFlipped}
          setIsFlipped={setIsFlipped}
          generatingCards={generatingCards}
          setGeneratingCards={setGeneratingCards}
          currentLanguage={currentLanguage}
          speakText={speakText}
        />
      )}

      {activeTab === 'feynman' && (
        <FeynmanMode
          selectedDocs={selectedDocs}
          feynmanChat={feynmanChat}
          setFeynmanChat={setFeynmanChat}
          feynmanTopic={feynmanTopic}
          setFeynmanTopic={setFeynmanTopic}
          feynmanLoading={feynmanLoading}
          setFeynmanLoading={setFeynmanLoading}
          currentLanguage={currentLanguage}
          toggleListening={toggleListening}
          isListeningFeynman={isListeningFeynman}
          feynmanGrade={feynmanGrade}
          setFeynmanGrade={setFeynmanGrade}
          feynmanPersona={feynmanPersona}
          setFeynmanPersona={setFeynmanPersona}
        />
      )}

      {activeTab === 'planner' && (
        <StudyPlanner
          selectedDocs={selectedDocs}
          examDate={examDate}
          setExamDate={setExamDate}
          studyPlan={studyPlan}
          setStudyPlan={setStudyPlan}
          plannerLoading={plannerLoading}
          setPlannerLoading={setPlannerLoading}
          timeLeft={timeLeft}
          setTimeLeft={setTimeLeft}
          isTimerRunning={isTimerRunning}
          setIsTimerRunning={setIsTimerRunning}
          setActiveBlock={setActiveBlock}
          currentLanguage={currentLanguage}
        />
      )}

      {/* Weak Topics Modal */}
      <WeakTopicsModal
        isOpen={showWeakTopicsModal}
        onClose={() => setShowWeakTopicsModal(false)}
        topics={weakTopics}
      />

      {/* Jargon Tooltip */}
      <JargonTooltip tooltip={jargonTooltip} />
    </div>
  );
}

export default App;