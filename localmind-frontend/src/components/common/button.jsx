import React from 'react';
import { playSound } from '@/components/utils/audio';

export const Button = ({ 
  children, 
  onClick, 
  variant = 'primary', 
  disabled = false, 
  className = '', 
  type = 'button', 
  title = '' 
}) => {
  const base = "font-bold rounded-xl transition-all duration-200 active:scale-95 flex items-center justify-center select-none shadow-sm disabled:opacity-40 disabled:pointer-events-none ";
  const variants = {
    primary: "bg-violet-600 hover:bg-violet-500 text-white shadow-[0_4px_12px_rgba(124,58,237,0.2)] px-6 py-3 text-sm",
    secondary: "bg-white hover:bg-violet-50 text-violet-700 border border-violet-200 px-5 py-2.5 text-sm",
    danger: "bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 px-4 py-2 text-xs",
    ghost: "bg-transparent hover:bg-violet-50 text-violet-600 px-3 py-1.5 text-xs border border-transparent",
    badge: "bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200 px-2.5 py-1 text-xs"
  };
  
  return (
    <button
      type={type}
      title={title}
      disabled={disabled}
      onClick={(e) => { 
        if (!disabled) playSound('click'); 
        if (onClick) onClick(e); 
      }}
      className={`${base} ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
};