import React from 'react';
import { Navbar } from '../components/Navbar';

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <div className="broadcast-bg flex min-h-screen flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      <footer className="border-t border-slate-800/80 bg-navy-950/80 py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="font-semibold text-slate-400">
            KRIKBUZZ <span className="text-limebuzz">LIVE</span> · Real-Time AI Cricket Broadcast Platform
          </div>
          <div>WebSocket Replay · Grounded Gemini AI · PostgreSQL &amp; Redis Ready</div>
        </div>
      </footer>
    </div>
  );
};
