import React from 'react';
import { TEAM_STYLES } from '../utils/format';

interface TeamCrestProps {
  short: string;
  size?: 'sm' | 'md' | 'lg';
}

export const TeamCrest: React.FC<TeamCrestProps> = ({ short, size = 'md' }) => {
  const key = short.toUpperCase();
  const style = TEAM_STYLES[key] || {
    bg: 'from-slate-600 to-slate-800',
    text: 'text-white',
    ring: 'border-slate-400/40',
    flag: key.slice(0, 2),
  };

  const dims =
    size === 'sm'
      ? 'h-8 w-8 text-[11px] rounded-lg'
      : size === 'lg'
        ? 'h-14 w-14 text-base rounded-2xl'
        : 'h-10 w-10 text-xs rounded-xl';

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center border bg-gradient-to-br font-display font-bold tracking-wider shadow-lg ${dims} ${style.bg} ${style.text} ${style.ring}`}
      aria-hidden="true"
    >
      {key.slice(0, 3)}
    </div>
  );
};
