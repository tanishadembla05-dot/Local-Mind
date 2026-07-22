import React from 'react';
import { Button } from '@/components/common/Button'

export const WeakTopicsModal = ({ isOpen, onClose, topics }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-[#2E1065]/30 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-violet-200 max-h-[80vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex justify-between items-center border-b border-violet-200 p-5 bg-violet-50">
          <div>
            <h2 className="text-base font-black text-violet-700 tracking-tight">Flagged Concepts</h2>
            <p className="text-[10px] text-violet-400 font-semibold uppercase tracking-wider">{topics.length} topics flagged for review</p>
          </div>
          <button 
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-violet-400 hover:text-red-500 hover:bg-red-50 transition-all"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {topics.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-sm text-violet-400 font-semibold">No concepts flagged yet.</p>
              <p className="text-xs text-violet-300 mt-1">Flag topics in Chat Tutor to track weak spots</p>
            </div>
          ) : (
            <div className="space-y-3">
              {topics.map(t => (
                <div key={t.id} className="weak-topic-card p-4 bg-white rounded-xl border border-violet-100 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-bold text-[#2E1065]">{t.topic_name}</span>
                    <span className="text-xs font-black px-2.5 py-1 rounded-lg bg-amber-100 text-amber-700 border border-amber-200">
                      {t.mistake_count} Flags
                    </span>
                  </div>
                  {t.ai_analogy && (
                    <div className="mt-2 text-xs text-[#2E1065]/70 bg-violet-50 p-3 rounded-lg border border-violet-100 leading-relaxed font-medium">
                      {t.ai_analogy}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};