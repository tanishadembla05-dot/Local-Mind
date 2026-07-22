import React from 'react';

export const JargonTooltip = ({ tooltip }) => {
  if (!tooltip) return null;
  
  const isLoading = tooltip.definition.includes("Decoding");

  return (
    <div 
      className="fixed bg-white text-[#2E1065] text-xs p-3.5 rounded-xl shadow-2xl max-w-[280px] z-50 border border-violet-200 transition-all duration-150" 
      style={{ left: tooltip.x, top: tooltip.y }}
    >
      <div className="flex items-center justify-between mb-1">
        <span className="font-black text-violet-600 uppercase tracking-wider">{tooltip.word}</span>
        {isLoading && <span className="w-2 h-2 rounded-full bg-violet-400 animate-ping"></span>}
      </div>
      <p className={`leading-relaxed ${isLoading ? 'text-violet-300 italic' : 'text-[#2E1065] font-medium'}`}>
        {tooltip.definition}
      </p>
    </div>
  );
};