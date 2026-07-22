import React, { useState } from 'react';
import { Button } from '@/components/common/Button'
import { NoDocsWarning } from '@/components/common/NoDocsWarning';
import { playSound } from '@/components/utils/audio';
import { API_BASE } from '@/components/utils/constants';

const DIFFICULTY_LABELS = { Hard: '🔴', Good: '🟡', Mastered: '🟢' };

export const Flashcards = ({
  selectedDocs,
  flashcards,
  setFlashcards,
  currentCard,
  setCurrentCard,
  isFlipped,
  setIsFlipped,
  generatingCards,
  setGeneratingCards,
  currentLanguage,
  speakText
}) => {
  const [cardRatings, setCardRatings] = useState({});

  const handleGenerate = async () => {
    if (selectedDocs.length === 0) return; 
    setGeneratingCards(true); 
    playSound('click');
    try {
      const res = await fetch(`${API_BASE}/generate-flashcards`, { 
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' }, 
        body: JSON.stringify({ target_files: selectedDocs, user_language: currentLanguage }) 
      });
      const data = await res.json();
      if (data.flashcards && data.flashcards.length > 0) { 
        setFlashcards(data.flashcards); 
        setCurrentCard(0); 
        setIsFlipped(false);
        setCardRatings({});
        playSound('success'); 
      } else { 
        alert(data.error || "Failed to generate."); 
        playSound('error'); 
      }
    } catch { 
      alert("Connection error."); 
      playSound('error'); 
    }
    setGeneratingCards(false);
  };

  const rateCard = (rating) => {
    playSound('click');
    setCardRatings(prev => ({ ...prev, [currentCard]: rating }));
    
    // Auto-advance to next card after rating
    if (currentCard < flashcards.length - 1) {
      setTimeout(() => {
        setCurrentCard(currentCard + 1);
        setIsFlipped(false);
      }, 300);
    }
  };

  const currentRating = cardRatings[currentCard];
  const ratedCount = Object.keys(cardRatings).length;
  const masteredCount = Object.values(cardRatings).filter(r => r === 'Mastered').length;

  return (
    <div className="w-full max-w-3xl flex-1 flex flex-col items-center justify-center min-h-[420px]">
      {selectedDocs.length === 0 && <NoDocsWarning />}
      {flashcards.length === 0 ? (
        <div className="text-center bg-white/60 backdrop-blur-sm p-10 rounded-2xl border border-violet-200 shadow-sm w-full max-w-lg">
          <h2 className="text-xl font-black text-violet-700 mb-2 uppercase tracking-wide">Active Recall Engine</h2>
          <p className="text-xs text-violet-400 mb-8 font-medium">Generate automated flashcard decks from your selected syllabus.</p>
          <Button onClick={handleGenerate} disabled={generatingCards || selectedDocs.length === 0} className="w-full">
            {generatingCards ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                GENERATING DECK...
              </span>
            ) : 'GENERATE FLASHCARDS'}
          </Button>
        </div>
      ) : (
        <div className="w-full flex flex-col items-center gap-5">
          {/* Progress bar */}
          <div className="w-full max-w-lg flex items-center gap-3 px-1">
            <div className="flex-1 h-1.5 bg-violet-100 rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-violet-500 to-purple-500 rounded-full transition-all duration-500" 
                style={{ width: `${((currentCard + 1) / flashcards.length) * 100}%` }}
              />
            </div>
            <span className="text-[10px] font-black text-violet-500 tabular-nums">{currentCard + 1}/{flashcards.length}</span>
            {ratedCount > 0 && (
              <span className="text-[10px] font-bold text-green-600">🟢 {masteredCount} mastered</span>
            )}
          </div>

          {/* Flashcard */}
          <div 
            onClick={() => { playSound('click'); setIsFlipped(!isFlipped); }} 
            className={`card-flip w-full max-w-lg aspect-video bg-white/60 backdrop-blur-sm border-2 ${
              isFlipped ? 'border-violet-500 shadow-[0_0_25px_rgba(124,58,237,0.12)]' : 'border-violet-200'
            } rounded-2xl cursor-pointer transition-all duration-300 flex flex-col items-center justify-center p-10 text-center relative select-none`}
          >
            <span className={`absolute top-5 left-5 text-[10px] font-black tracking-widest uppercase px-2 py-1 rounded ${
              isFlipped ? 'text-violet-600 bg-violet-100' : 'text-violet-400 bg-violet-50'
            }`}>{isFlipped ? 'ANSWER' : 'QUESTION'}</span>
            <span className="absolute top-5 right-5">
              <Button variant="ghost" onClick={(e) => { e.stopPropagation(); speakText(isFlipped ? flashcards[currentCard].answer : flashcards[currentCard].question); }}>🔊 Speak</Button>
            </span>
            {currentRating && (
              <span className="absolute top-5 right-24 text-[10px] font-black text-violet-500">
                {DIFFICULTY_LABELS[currentRating]} {currentRating}
              </span>
            )}
            <p className="text-xl font-bold text-[#2E1065] leading-relaxed">{isFlipped ? flashcards[currentCard].answer : flashcards[currentCard].question}</p>
            <span className="absolute bottom-5 text-[9px] text-violet-300 font-bold uppercase tracking-widest">Click to Flip</span>
          </div>

          {/* Navigation + Rating */}
          <div className="flex flex-col items-center gap-3 w-full max-w-lg">
            <div className="flex items-center gap-4 bg-white/60 backdrop-blur-sm px-6 py-3 rounded-2xl border border-violet-200 shadow-sm w-full justify-center">
              <Button variant="secondary" onClick={() => { setCurrentCard(Math.max(0, currentCard - 1)); setIsFlipped(false); }} disabled={currentCard === 0}>PREV</Button>
              <span className="text-xs font-black text-violet-600 px-3">{currentCard + 1} / {flashcards.length}</span>
              <Button variant="secondary" onClick={() => { setCurrentCard(Math.min(flashcards.length - 1, currentCard + 1)); setIsFlipped(false); }} disabled={currentCard === flashcards.length - 1}>NEXT</Button>
            </div>

            {/* Difficulty Rating Buttons */}
            <div className="flex items-center gap-2 w-full justify-center">
              <span className="text-[10px] font-bold text-violet-400 uppercase tracking-wider mr-2">Rate:</span>
              {['Hard', 'Good', 'Mastered'].map(rating => (
                <button
                  key={rating}
                  onClick={() => rateCard(rating)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 active:scale-95 ${
                    currentRating === rating
                      ? rating === 'Hard' ? 'bg-red-500 text-white shadow-md' 
                        : rating === 'Good' ? 'bg-amber-500 text-white shadow-md'
                        : 'bg-green-500 text-white shadow-md'
                      : 'bg-white/60 border border-violet-200 text-violet-600 hover:bg-violet-50'
                  }`}
                >
                  {DIFFICULTY_LABELS[rating]} {rating}
                </button>
              ))}
            </div>
          </div>

          {/* Regenerate button */}
          <Button variant="secondary" onClick={handleGenerate} disabled={generatingCards} className="mt-2">
            {generatingCards ? 'Generating...' : '↻ New Deck'}
          </Button>
        </div>
      )}
    </div>
  );
};