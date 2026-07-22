import React, { useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { Button } from '@/components/common/Button'
import { NoDocsWarning } from '@/components/common/NoDocsWarning';
import { playSound } from '@/components/utils/audio';
import { API_BASE } from '@/components/utils/constants';

export const ChatTutor = ({
  selectedDocs,
  chatHistory,
  setChatHistory,
  loading,
  setLoading,
  question,
  setQuestion,
  currentLanguage,
  speakText,
  speakingMsgIndex,
  handleFlagWeakTopic,
  flaggedItems,
  toggleListening,
  isListeningChat,
  handleTextDoubleClick
}) => {
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, loading]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!question.trim() || selectedDocs.length === 0) return;
    const q = question; 
    setQuestion('');
    setChatHistory(p => [...p, { sender: 'user', text: q }, { sender: 'ai', text: '' }]);
    setLoading(true); 
    playSound('send');
    
    try {
      const res = await fetch(`${API_BASE}/ask-pdf`, { 
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' }, 
        body: JSON.stringify({ target_files: selectedDocs, question: q, user_language: currentLanguage }) 
      });
      const reader = res.body.getReader(); 
      const decoder = new TextDecoder();
      let aiMsg = ""; 
      let first = true;
      while (true) {
        const { done, value } = await reader.read(); 
        if (done) break;
        if (first) { setLoading(false); first = false; playSound('success'); }
        aiMsg += decoder.decode(value, { stream: true });
        setChatHistory(p => { const u = [...p]; u[u.length - 1] = { ...u[u.length - 1], text: aiMsg }; return u; });
      }
      setLoading(false);
      fetch(`${API_BASE}/history`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file_name: selectedDocs.join(','), user_text: q, ai_text: aiMsg }) });
    } catch { 
      setLoading(false); 
      playSound('error'); 
    }
  };

  return (
    <>
      {selectedDocs.length === 0 && <NoDocsWarning />}
      <div 
        onDoubleClick={handleTextDoubleClick} 
        title="Double-click any word to decode it with LocalMind AI!"
        className="w-full max-w-3xl flex-1 bg-white/60 border border-violet-200 rounded-2xl p-6 overflow-y-auto min-h-[420px] max-h-[600px] flex flex-col gap-4 shadow-sm cursor-text backdrop-blur-sm"
      >
        {chatHistory.length === 0 ? (
          <div className="m-auto text-center text-violet-400 font-medium text-sm">
            Select documents above and ask a question to begin.<br />
            <span className="text-xs text-violet-500 font-bold mt-2 inline-block">💡 Tip: Double-click any technical term in the chat for an instant AI explanation!</span>
          </div>
        ) : (
          chatHistory.map((msg, idx) => (
            <div key={idx} className={`p-4 rounded-2xl max-w-[85%] leading-relaxed shadow-sm ${msg.sender === 'user' ? 'bg-violet-600 text-white self-end rounded-br-none' : 'bg-violet-50 text-[#2E1065] self-start rounded-bl-none border border-violet-200'}`}>
              <div className={`text-[9px] font-black uppercase tracking-widest mb-1 ${msg.sender === 'user' ? 'text-violet-200' : 'text-violet-400'}`}>{msg.sender === 'user' ? 'You' : 'LocalMind AI'}</div>
              {msg.sender === 'ai' ? (
                <div className="prose-localmind text-sm font-medium">
                  <ReactMarkdown>{msg.text || (loading ? 'Thinking...' : '')}</ReactMarkdown>
                </div>
              ) : (
                <div className="whitespace-pre-wrap text-sm font-medium">{msg.text}</div>
              )}
              {msg.sender === 'ai' && msg.text && (
                <div className="flex gap-2 mt-3 select-none">
                  <Button variant="badge" onClick={() => speakText(msg.text, `chat-${idx}`)}>{speakingMsgIndex === `chat-${idx}` ? '⏹ Stop' : '🔊 Speak'}</Button>
                  <Button variant="badge" onClick={() => handleFlagWeakTopic('Chat Query', msg.text, `chat-flag-${idx}`)}>{flaggedItems.has(`chat-flag-${idx}`) ? '✅ Flagged' : '🚩 Flag Weak'}</Button>
                </div>
              )}
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSubmit} className="w-full max-w-3xl mt-4 flex gap-2">
        <input type="text" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask a question..." disabled={loading || selectedDocs.length === 0} className="flex-1 bg-white/60 backdrop-blur-sm border border-violet-200 rounded-xl px-4 py-3 text-sm font-medium text-[#2E1065] placeholder:text-violet-300 focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 shadow-sm transition-all" />
        <button 
          type="button"
          onClick={() => toggleListening('chat', setQuestion)} 
          className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-300 font-bold text-sm ${
            isListeningChat 
              ? 'bg-violet-600 text-white record-active' 
              : 'bg-white/60 border border-violet-200 text-violet-500 hover:bg-violet-50 hover:border-violet-400'
          }`}
          title={isListeningChat ? 'Stop recording' : 'Voice input'}
        >
          {isListeningChat ? (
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
        <Button type="submit" disabled={loading || !question.trim() || selectedDocs.length === 0}>SEND</Button>
      </form>
    </>
  );
};