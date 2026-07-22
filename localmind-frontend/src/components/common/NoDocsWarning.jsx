import React from 'react';

export const NoDocsWarning = () => (
  <div className="w-full max-w-3xl bg-amber-50 border-2 border-amber-300 rounded-xl p-4 text-center shadow-md mb-4 text-amber-800 font-bold text-xs tracking-wide uppercase">
    Notice: Please select at least one document from the table above to activate the RAG engine.
  </div>
);