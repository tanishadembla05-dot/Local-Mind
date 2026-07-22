import React, { useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { Button } from '@/components/common/Button'
import { NoDocsWarning } from '@/components/common/NoDocsWarning';
import { playSound } from '@/components/utils/audio';
import { API_BASE } from '@/components/utils/constants';

// Grade badge color map — kept multi-color for semantic clarity
const GRADE_STYLES = {
  A: 'bg-green-100 text-green-700 border-green-300',
  B: 'bg-blue-100 text-blue-700 border-blue-300',
  C: 'bg-amber-100 text-amber-700 border-amber-300',
  F: 'bg-red-100 text-red-700 border-red-300',
};

const GRADE_LABELS = {
  A: 'Excellent',
  B: 'Good',
  C: 'Needs Work',
  F: 'Review Again',
};

const PERSONAS = [
  { value: '10-year-old', label: 'Level 1: 10-Year-Old', desc: 'Simple, curious, asks basic questions' },
  { value: 'skeptical-classmate', label: 'Level 2: Skeptical Classmate', desc: 'Challenges your reasoning' },
  { value: 'strict-examiner', label: 'Level 3: Strict Examiner', desc: 'Demands precise, rigorous answers' },
];

export const FeynmanMode = ({
  selectedDocs,
  feynmanChat,
  setFeynmanChat,
  feynmanTopic,
  setFeynmanTopic,
  feynmanLoading,
  setFeynmanLoading,
  currentLanguage,
  toggleListening,
  isListeningFeynman,
  feynmanGrade,
  setFeynmanGrade,
  feynmanPersona,
  setFeynmanPersona
}) => {
  const feynmanEndRef = useRef(null);

  useEffect(() => {
    feynmanEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [feynmanChat, feynmanLoading]);

  const handleSubmit = async (e) => {
    e.preventDefault(); 
    if (!feynmanTopic.trim() || feynmanLoading || selectedDocs.length === 0) return;
    const u = feynmanTopic; 
    setFeynmanTopic('');
    setFeynmanChat(p => [...p, { sender: 'user', text: u }]); 
    setFeynmanLoading(true); 
    setFeynmanGrade(null);
    playSound('send');
    try {
      const res = await fetch(`${API_BASE}/feynman-evaluate`, { 
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' }, 
        body: JSON.stringify({ 
          target_files: selectedDocs, 
          user_explanation: u, 
          chat_history: feynmanChat, 
          user_language: currentLanguage,
          persona: feynmanPersona
        }) 
      });
      const data = await res.json();
      setFeynmanChat(p => [...p, { sender: 'ai', text: data.reply }]); 
      if (data.grade) setFeynmanGrade(data.grade);
      playSound('success');
    } catch { 
      playSound('error'); 
    }
    setFeynmanLoading(false);
  };

  const currentPersona = PERSONAS.find(p => p.value === feynmanPersona) || PERSONAS[0];

  return (
    <>
      {selectedDocs.length === 0 && <NoDocsWarning />}
      
      {/* Persona Selector Header */}
      <div className="w-full max-w-3xl mb-4 flex items-center justify-between bg-white/60 backdrop-blur-sm border border-violet-200 rounded-2xl p-4 shadow-sm">
        <div className="flex-1 min-w-0 mr-4">
          <h3 className="text-xs font-black text-violet-600 uppercase tracking-widest">AI Student Persona</h3>
          <p className="text-[10px] text-violet-400 mt-0.5 truncate">{currentPersona.desc}</p>
        </div>
        <select
          value={feynmanPersona}
          onChange={(e) => { playSound('click'); setFeynmanPersona(e.target.value); }}
          className="persona-select bg-white border border-violet-200 text-xs font-bold text-[#2E1065] px-3 py-2.5 rounded-xl focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 cursor-pointer shadow-sm min-w-[220px]"
        >
          {PERSONAS.map(p => (
            <option key={p.value} value={p.value}>{p.label}</option>
          ))}
        </select>
      </div>

      {/* Chat Area */}
      <div className="w-full max-w-3xl flex-1 bg-white/60 border border-violet-200 rounded-2xl p-6 overflow-y-auto min-h-[420px] max-h-[600px] flex flex-col gap-4 shadow-sm backdrop-blur-sm">
        {feynmanChat.map((msg, idx) => (
          <div key={idx} className={`p-4 rounded-2xl max-w-[85%] leading-relaxed shadow-sm ${msg.sender === 'user' ? 'bg-violet-600 text-white self-end rounded-br-none' : 'bg-violet-50 text-[#2E1065] self-start rounded-bl-none border border-violet-200'}`}>
            <div className={`text-[9px] font-black uppercase tracking-widest mb-1 flex items-center gap-2 ${msg.sender === 'user' ? 'text-violet-200' : 'text-violet-400'}`}>
              <span>{msg.sender === 'user' ? 'You (Teacher)' : `AI Student · ${currentPersona.label}`}</span>
              {msg.sender === 'ai' && idx === feynmanChat.length - 1 && feynmanGrade && GRADE_STYLES[feynmanGrade] && (
                <span className={`grade-badge inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${GRADE_STYLES[feynmanGrade]}`}>
                  <span className="text-[11px]">{feynmanGrade}</span>
                  <span className="hidden sm:inline">— {GRADE_LABELS[feynmanGrade]}</span>
                </span>
              )}
            </div>
            {msg.sender === 'ai' ? (
              <div className="prose-localmind text-sm font-medium">
                <ReactMarkdown>{msg.text}</ReactMarkdown>
              </div>
            ) : (
              <div className="text-sm font-medium">{msg.text}</div>
            )}
          </div>
        ))}
        {feynmanLoading && (
          <div className="p-4 rounded-2xl max-w-[85%] bg-violet-50 text-[#2E1065] self-start rounded-bl-none border border-violet-200 shadow-sm">
            <div className="text-[9px] font-black uppercase tracking-widest mb-1 text-violet-400">AI Student · {currentPersona.label}</div>
            <div className="text-sm font-medium text-violet-400 italic flex items-center gap-2">
              <span className="w-4 h-4 border-2 border-violet-400 border-t-transparent rounded-full animate-spin inline-block"></span>
              Thinking...
            </div>
          </div>
        )}
        <div ref={feynmanEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="w-full max-w-3xl mt-4 flex gap-2">
        <input type="text" placeholder="Explain a concept simply..." value={feynmanTopic} onChange={(e) => setFeynmanTopic(e.target.value)} disabled={feynmanLoading || selectedDocs.length === 0} className="flex-1 bg-white/60 backdrop-blur-sm border border-violet-200 rounded-xl px-4 py-3 text-sm font-medium text-[#2E1065] placeholder:text-violet-300 focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 shadow-sm transition-all" />
        <button 
          type="button"
          onClick={() => toggleListening('feynman', setFeynmanTopic)} 
          className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-300 font-bold text-sm ${
            isListeningFeynman 
              ? 'bg-violet-600 text-white record-active' 
              : 'bg-white/60 border border-violet-200 text-violet-500 hover:bg-violet-50 hover:border-violet-400'
          }`}
          title={isListeningFeynman ? 'Stop recording' : 'Voice input'}
        >
          {isListeningFeynman ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="6" width="12" height="12" rx="2"/>
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
              <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
              <line x1="12" y1="19" x2="12" y2="23"/>
              <line x1="8" y1="23" x2="16" y2="23"/>
            </svg>
          )}
        </button>
        <Button type="submit" disabled={feynmanLoading || !feynmanTopic.trim() || selectedDocs.length === 0}>TEACH</Button>
      </form>
    </>
  );
};