import React, { useState, useRef, useCallback } from 'react';
import { Button } from '@/components/common/Button'
import { playSound } from '@/components/utils/audio';
import { API_BASE } from '@/components/utils/constants';

export const StudyPlanner = ({
  selectedDocs,
  examDate,
  setExamDate,
  studyPlan,
  setStudyPlan,
  plannerLoading,
  setPlannerLoading,
  timeLeft,
  setTimeLeft,
  isTimerRunning,
  setIsTimerRunning,
  setActiveBlock,
  currentLanguage
}) => {
  const [expandedCard, setExpandedCard] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef(null);
  const [voiceNote, setVoiceNote] = useState('');

  const handleGeneratePlan = async () => {
    if (!examDate || selectedDocs.length === 0) return; 
    setPlannerLoading(true); 
    playSound('click');
    try {
      const res = await fetch(`${API_BASE}/generate-study-plan`, { 
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' }, 
        body: JSON.stringify({ target_files: selectedDocs, exam_date: examDate, user_language: currentLanguage }) 
      });
      const d = await res.json(); 
      setStudyPlan(d.plan || []); 
      playSound('success');
    } catch { 
      playSound('error'); 
    }
    setPlannerLoading(false);
  };

  const handleDeleteItem = (index) => {
    playSound('delete');
    setStudyPlan(prev => prev.filter((_, i) => i !== index));
    if (expandedCard === index) setExpandedCard(null);
  };

  const toggleCard = (index) => {
    playSound('click');
    setExpandedCard(expandedCard === index ? null : index);
  };

  const toggleRecording = useCallback(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Speech recognition is not supported in this browser.');
      return;
    }

    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
      setIsRecording(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = currentLanguage === 'Hindi' ? 'hi-IN' : currentLanguage === 'French' ? 'fr-FR' : currentLanguage === 'Spanish' ? 'es-ES' : currentLanguage === 'German' ? 'de-DE' : 'en-US';

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setVoiceNote(prev => prev ? prev + ' ' + transcript : transcript);
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setIsRecording(false);
    };
    recognition.onerror = () => {
      recognitionRef.current = null;
      setIsRecording(false);
    };

    recognitionRef.current = recognition;
    setIsRecording(true);
    recognition.start();
    playSound('click');
  }, [currentLanguage]);

  const isUrgent = (item) => {
    return item.topic && (
      item.topic.toLowerCase().includes('urgent revision') || 
      item.goal?.toLowerCase().includes('flagged') ||
      item.goal?.toLowerCase().includes('weak spot')
    );
  };

  const minutes = Math.floor(timeLeft / 60).toString().padStart(2, '0');
  const seconds = (timeLeft % 60).toString().padStart(2, '0');
  const timerProgress = ((25 * 60 - timeLeft) / (25 * 60)) * 100;

  return (
    <div className="w-full max-w-3xl flex-1 space-y-6">
      {/* Timer Card */}
      <div className="bg-white/60 backdrop-blur-sm rounded-2xl border border-violet-200 shadow-sm overflow-hidden">
        <div className="h-1 bg-violet-100 w-full">
          <div 
            className="h-full bg-gradient-to-r from-violet-400 to-purple-500 transition-all duration-1000 ease-linear rounded-r-full"
            style={{ width: `${timerProgress}%` }}
          />
        </div>
        
        <div className="p-6">
          <div className="flex justify-between items-center mb-5">
            <div>
              <h2 className="text-lg font-black text-violet-700 tracking-tight">
                Focus Timer & Schedule
              </h2>
              <p className="text-xs text-violet-400 mt-1 font-medium">Stay focused with Pomodoro sessions</p>
            </div>
            <div className="text-center">
              <div className="text-4xl font-black tabular-nums text-violet-600">
                {minutes}:{seconds}
              </div>
              <p className="text-[10px] text-violet-400 font-bold uppercase tracking-widest mt-1">
                {isTimerRunning ? 'Focusing...' : 'Ready'}
              </p>
            </div>
          </div>

          <div className="flex gap-3 mb-6">
            <button
              onClick={() => { setIsTimerRunning(!isTimerRunning); playSound('timer'); }}
              className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all duration-300 ${
                isTimerRunning 
                  ? 'bg-amber-500 text-white shadow-[0_4px_15px_rgba(245,158,11,0.2)] hover:bg-amber-400' 
                  : 'bg-violet-600 text-white shadow-[0_4px_15px_rgba(124,58,237,0.2)] hover:bg-violet-500'
              } active:scale-[0.98]`}
            >
              {isTimerRunning ? '⏸ PAUSE TIMER' : '▶ START 25M FOCUS'}
            </button>
            <button
              onClick={() => { setIsTimerRunning(false); setTimeLeft(25 * 60); playSound('click'); }}
              className="px-5 py-3 rounded-xl font-bold text-sm bg-violet-50 text-violet-600 hover:bg-violet-100 border border-violet-200 transition-all active:scale-95"
            >
              ↺ RESET
            </button>
          </div>

          <div className="flex gap-3 bg-violet-50 p-4 rounded-xl border border-violet-200">
            <input 
              type="date" 
              onChange={(e) => setExamDate(e.target.value)} 
              className="bg-white p-2.5 rounded-lg text-xs font-bold border border-violet-200 text-[#2E1065] focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 flex-1 transition-all" 
            />
            <Button onClick={handleGeneratePlan} disabled={plannerLoading || selectedDocs.length === 0}>
              {plannerLoading ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  GENERATING...
                </span>
              ) : 'GENERATE PLAN'}
            </Button>
          </div>
        </div>
      </div>

      {/* Voice Note Recorder */}
      <div className="bg-white/60 backdrop-blur-sm rounded-2xl border border-violet-200 shadow-sm p-4">
        <div className="flex items-center gap-3">
          <button
            onClick={toggleRecording}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 ${
              isRecording 
                ? 'bg-violet-600 text-white record-active' 
                : 'bg-violet-600 text-white hover:bg-violet-500 hover:shadow-lg hover:scale-105'
            }`}
            title={isRecording ? 'Stop recording' : 'Record voice note'}
          >
            {isRecording ? (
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
          <div className="flex-1">
            <input 
              type="text" 
              value={voiceNote}
              onChange={(e) => setVoiceNote(e.target.value)}
              placeholder={isRecording ? "Listening..." : "Record a voice note for your study session..."}
              className="w-full bg-transparent text-sm font-medium text-[#2E1065] placeholder:text-violet-300 focus:outline-none"
            />
          </div>
          {isRecording && (
            <span className="flex items-center gap-1.5 text-xs font-bold text-violet-600">
              <span className="w-2 h-2 rounded-full bg-violet-600 animate-pulse"/>
              REC
            </span>
          )}
        </div>
      </div>

      {/* Study Plan Cards */}
      {studyPlan.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-black text-violet-500 uppercase tracking-widest">
              Your Study Plan • {studyPlan.length} Tasks
            </h3>
          </div>

          {studyPlan.map((item, i) => {
            const urgent = isUrgent(item);
            const isExpanded = expandedCard === i;
            
            return (
              <div 
                key={i} 
                className={`study-card-enter rounded-2xl border overflow-hidden transition-all duration-300 ${
                  urgent 
                    ? 'border-amber-300 bg-amber-50 urgent-pulse' 
                    : 'border-violet-200 bg-white/60 backdrop-blur-sm hover:border-violet-400 hover:shadow-md'
                }`}
                style={{ animationDelay: `${i * 0.05}s` }}
              >
                <div 
                  className="flex items-center gap-3 p-4 cursor-pointer group"
                  onClick={() => toggleCard(i)}
                >
                  <div className={`day-badge flex-shrink-0 ${urgent ? 'bg-gradient-to-r from-amber-500 to-orange-500' : ''}`}>
                    Day {item.day}
                  </div>

                  <div className="flex-1 min-w-0">
                    <h3 className={`text-sm font-bold truncate ${urgent ? 'text-amber-800' : 'text-[#2E1065]'}`}>
                      {item.topic}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDeleteItem(i); }}
                      className="delete-btn w-8 h-8 rounded-lg flex items-center justify-center text-violet-300 hover:text-red-500 hover:bg-red-50 transition-all"
                      title="Delete this task"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6"/>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                        <line x1="10" y1="11" x2="10" y2="17"/>
                        <line x1="14" y1="11" x2="14" y2="17"/>
                      </svg>
                    </button>

                    <button
                      onClick={(e) => { 
                        e.stopPropagation(); 
                        setActiveBlock(item.topic); 
                        setTimeLeft(25 * 60); 
                        setIsTimerRunning(true); 
                        playSound('timer'); 
                      }}
                      className="focus-btn px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold shadow-sm"
                    >
                      ▶ FOCUS
                    </button>

                    <div className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform duration-300 ${isExpanded ? 'rotate-180 bg-violet-100 text-violet-600' : 'bg-violet-50 text-violet-400 group-hover:bg-violet-100 group-hover:text-violet-500'}`}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="6 9 12 15 18 9"/>
                      </svg>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="study-card-expanded border-t border-violet-100 bg-violet-50/50 px-4 pb-4 pt-3">
                    {urgent && item.goal?.toLowerCase().includes('flagged') ? (
                      <div>
                        <p className="text-sm font-semibold text-amber-800 leading-relaxed">
                          Review your flagged weak spot: <span className="font-bold text-amber-900">{item.topic.replace('Urgent Revision: ', '')}</span> before proceeding.
                        </p>
                        <p className="text-xs text-amber-600 mt-1.5 font-medium bg-amber-100 inline-block px-2 py-0.5 rounded-md">
                          {item.goal}
                        </p>
                      </div>
                    ) : (
                      <p className="text-sm text-[#2E1065]/70 leading-relaxed font-medium">{item.goal}</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {studyPlan.length === 0 && !plannerLoading && (
        <div className="text-center py-16 bg-white/60 backdrop-blur-sm rounded-2xl border border-dashed border-violet-300">
          <h3 className="text-sm font-bold text-violet-700 mb-1">No Study Plan Yet</h3>
          <p className="text-xs text-violet-400 font-medium">Select documents and set an exam date to generate your personalized plan</p>
        </div>
      )}
    </div>
  );
};