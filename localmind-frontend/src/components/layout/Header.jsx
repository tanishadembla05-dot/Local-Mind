import React from 'react';
import { playSound } from '@/components/utils/audio';

export const Header = ({
  uploadStatus,
  handleFileUpload,
  selectedDocs,
  documents,
  currentLanguage,
  setCurrentLanguage,
  setSelectedDocs,
  deleteDocument,
  activeTab,
  setActiveTab,
  onOpenWeakTopics
}) => {
  const displayName = (name) => name.replace('uploads/', '').replace('./', '').replace(/\\/g, '/');

  return (
    <header className="w-full max-w-3xl flex flex-col gap-4 border-b-2 border-violet-200 pb-6 mb-6">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-violet-600 to-purple-500">
            LOCALMIND STUDY OS
          </h1>
          <p className="text-xs text-violet-400 mt-1 font-bold tracking-widest uppercase">100% Offline RAG Intelligence</p>
        </div>

        <div className="flex items-center gap-3 bg-white/60 backdrop-blur-sm px-4 py-2 rounded-xl border border-violet-200 shadow-sm">
          <label className="cursor-pointer bg-violet-600 hover:bg-violet-500 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all shadow-sm active:scale-95">
            {uploadStatus === 'Processing...' ? 'Processing...' : '+ Upload PDFs'}
            <input type="file" accept=".pdf" multiple className="hidden" disabled={uploadStatus === 'Processing...'} onChange={handleFileUpload} />
          </label>
          {uploadStatus && (
            <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${uploadStatus === 'Ready' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
              {uploadStatus}
            </span>
          )}
          <span className="text-xs text-violet-500 font-bold border-l pl-3 border-violet-200">
            {selectedDocs.length} / {documents.length} Selected
          </span>
        </div>

        <select
          value={currentLanguage}
          onChange={(e) => { playSound('click'); setCurrentLanguage(e.target.value); }}
          className="bg-white/60 backdrop-blur-sm border border-violet-200 text-xs font-bold text-[#2E1065] px-3 py-2 rounded-xl focus:outline-none focus:border-violet-500 cursor-pointer shadow-sm persona-select"
        >
          <option value="English">English</option>
          <option value="Hindi">Hindi</option>
          <option value="French">French</option>
          <option value="Spanish">Spanish</option>
          <option value="German">German</option>
        </select>
      </div>

      {/* DOCUMENT TABLE */}
      {documents.length > 0 && (
        <div className="bg-white/60 backdrop-blur-sm rounded-2xl border border-violet-200 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 bg-violet-50 border-b border-violet-200 text-xs font-bold">
            <button onClick={() => { playSound('click'); setSelectedDocs(selectedDocs.length === documents.length ? [] : documents.map(d => d.name)); }} className="text-violet-600 hover:text-violet-700 font-black uppercase tracking-wider">
              {selectedDocs.length === documents.length ? '[ Deselect All ]' : '[ Select All ]'}
            </button>
            <span className="text-[10px] uppercase tracking-widest text-violet-400">Active Syllabus Files</span>
          </div>
          <div className="divide-y divide-violet-100 max-h-[180px] overflow-y-auto">
            {documents.map((doc) => (
              <div key={doc.id} className={`flex items-center gap-3 px-4 py-2.5 transition-colors ${selectedDocs.includes(doc.name) ? 'bg-violet-50 font-semibold' : 'hover:bg-violet-50/50'}`}>
                <input
                  type="checkbox"
                  checked={selectedDocs.includes(doc.name)}
                  onChange={() => { playSound('click'); setSelectedDocs(p => p.includes(doc.name) ? p.filter(n => n !== doc.name) : [...p, doc.name]); }}
                  className="w-4 h-4 rounded border-violet-300 cursor-pointer accent-violet-600"
                />
                <span className="flex-1 text-xs text-[#2E1065] truncate" title={doc.name}>{displayName(doc.name)}</span>
                <span className="text-[10px] text-violet-400 font-bold">{doc.pages} Pages</span>
                <span className="text-[10px] font-black px-2 py-0.5 rounded bg-green-100 text-green-700 uppercase tracking-wide">{doc.status}</span>
                <button 
                  onClick={() => deleteDocument(doc.id, doc.name)} 
                  className="delete-btn w-7 h-7 rounded-lg flex items-center justify-center text-violet-300 hover:text-red-500 hover:bg-red-50 transition-all"
                  title="Delete document"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="3 6 5 6 21 6"/>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                    <line x1="10" y1="11" x2="10" y2="17"/>
                    <line x1="14" y1="11" x2="14" y2="17"/>
                  </svg>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB NAVIGATION */}
      <div className="flex gap-6 mt-2 border-b border-violet-200">
        {[
          { id: 'chat', label: 'Chat Tutor' }, 
          { id: 'flashcards', label: 'Flashcards' }, 
          { id: 'feynman', label: 'Feynman Mode' }, 
          { id: 'planner', label: 'Study Planner' }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => { playSound('click'); setActiveTab(tab.id); }}
            className={`pb-3 text-xs font-black uppercase tracking-wider transition-all border-b-2 ${
              activeTab === tab.id 
                ? 'text-violet-600 border-violet-500' 
                : 'text-violet-300 border-transparent hover:text-violet-500'
            }`}
          >
            {tab.label}
          </button>
        ))}
        <button onClick={onOpenWeakTopics} className="pb-3 text-xs font-black uppercase tracking-wider text-amber-600 hover:text-amber-700 ml-auto">
          Weak Topics
        </button>
      </div>
    </header>
  );
};