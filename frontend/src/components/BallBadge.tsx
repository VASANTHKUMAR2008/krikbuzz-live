import React from 'react';
import { BallEvent } from '../types';
import { formatBallLabel } from '../utils/format';

interface BallBadgeProps {
  ball: BallEvent;
  size?: 'sm' | 'md' | 'lg';
}

export const BallBadge: React.FC<BallBadgeProps> = ({ ball, size = 'md' }) => {
  const label = formatBallLabel(ball);

  let colorClass = 'bg-navy-800 text-slate-200 border-slate-600/50';
  if (ball.wicket) {
    colorClass = 'bg-dangerbuzz text-white border-red-300/60 shadow-danger';
  } else if (ball.runs === 6) {
    colorClass = 'bg-limebuzz text-navy-950 border-lime-200 shadow-lime';
  } else if (ball.runs === 4) {
    colorClass = 'bg-cyanbuzz text-navy-950 border-cyan-200 shadow-cyan';
  } else if (ball.extraType) {
    colorClass = 'bg-amber-400/20 text-amber-300 border-amber-400/50';
  } else if (ball.runs === 0) {
    colorClass = 'bg-navy-900 text-slate-400 border-slate-700/60';
  }

  const sizeClass =
    size === 'sm'
      ? 'h-7 min-w-[28px] px-1.5 text-[11px]'
      : size === 'lg'
        ? 'h-10 min-w-[40px] px-2.5 text-sm'
        : 'h-8 min-w-[32px] px-2 text-xs';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-lg border font-mono font-bold tabular-nums ${sizeClass} ${colorClass}`}
      title={`Over ${ball.over}.${ball.ball} · ${ball.batter} vs ${ball.bowler}`}
    >
      {label}
    </span>
  );
};
