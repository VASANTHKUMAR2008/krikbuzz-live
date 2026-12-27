import React from 'react';

export const BrandLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-navy-800 border border-limebuzz/40 shadow-lime">
        <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="11" fill="#B7F34A" />
          <path
            d="M9 10c4.5 2 8.5 7 14 12"
            stroke="#080D18"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeDasharray="2.2 2.4"
          />
          <path
            d="M23 10c-4.5 2-8.5 7-14 12"
            stroke="#080D18"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeDasharray="1.5 2.5"
          />
        </svg>
        <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-dangerbuzz ring-2 ring-navy-950 live-dot" />
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display text-lg font-bold tracking-tight text-[#F5F7FA]">
            KRIKBUZZ <span className="text-limebuzz">LIVE</span>
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
            AI Match Centre
          </span>
        </div>
      )}
    </div>
  );
};
