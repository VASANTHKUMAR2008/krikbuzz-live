import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Radio } from 'lucide-react';
import { BallEvent } from '../../types';
import { BallBadge } from '../BallBadge';

type FilterKey = 'all' | 'wickets' | 'boundaries' | 'extras';

export const CommentaryTab: React.FC<{ balls: BallEvent[] }> = ({ balls }) => {
  const [filter, setFilter] = useState<FilterKey>('all');

  const filtered = useMemo(() => {
    const rev = [...balls].reverse();
    if (filter === 'wickets') return rev.filter((b) => b.wicket);
    if (filter === 'boundaries') return rev.filter((b) => b.runs === 4 || b.runs === 6);
    if (filter === 'extras') return rev.filter((b) => Boolean(b.extraType));
    return rev;
  }, [balls, filter]);

  const filters: Array<{ id: FilterKey; label: string }> = [
    { id: 'all', label: `All (${balls.length})` },
    { id: 'boundaries', label: 'Boundaries' },
    { id: 'wickets', label: 'Wickets' },
    { id: 'extras', label: 'Extras' },
  ];

  const rowStyle = (b: BallEvent) => {
    if (b.wicket) return 'border-dangerbuzz/45 bg-dangerbuzz/10';
    if (b.runs === 6) return 'border-limebuzz/45 bg-limebuzz/10';
    if (b.runs === 4) return 'border-cyanbuzz/40 bg-cyanbuzz/10';
    if (b.extraType) return 'border-amber-400/35 bg-amber-400/5';
    return 'border-slate-700/40 bg-navy-800/75';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {filters.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === f.id
                  ? 'bg-limebuzz text-navy-950'
                  : 'border border-slate-700/60 bg-navy-800 text-slate-300 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
          <Radio className="h-3.5 w-3.5 text-limebuzz live-dot" />
          Auto-updating ball-by-ball feed
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="card-surface rounded-2xl p-10 text-center text-sm text-slate-400">
          No deliveries match this filter yet.
        </div>
      ) : (
        <div className="max-h-[600px] space-y-2.5 overflow-y-auto pr-1">
          {filter === 'wickets' && (
            <div className="relative h-32 overflow-hidden rounded-2xl border border-dangerbuzz/40">
              <img
                src="/images/wicket-moment.jpg"
                alt="Wicket breakthrough"
                className="h-full w-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#080D18]/90 via-[#080D18]/50 to-transparent" />
              <div className="absolute inset-y-0 left-5 flex flex-col justify-center">
                <span className="text-[10px] font-bold uppercase tracking-widest text-dangerbuzz">
                  Wicket Highlights
                </span>
                <span className="font-display text-lg font-bold text-white">
                  {filtered.length} Breakthrough{filtered.length === 1 ? '' : 's'}
                </span>
              </div>
            </div>
          )}
          <AnimatePresence initial={false}>
            {filtered.map((b) => (
              <motion.div
                key={b.seq}
                initial={{ opacity: 0, y: -10, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.22 }}
                className={`flex items-start gap-3.5 rounded-2xl border p-4 ${rowStyle(b)}`}
              >
                <div className="flex flex-col items-center gap-1.5">
                  <span className="font-mono text-xs font-bold text-slate-300 tabular-nums">
                    {Math.max(0, b.over - 1)}.{b.ball}
                  </span>
                  <BallBadge ball={b} size="md" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-white">
                      {b.bowler} <span className="text-slate-400">to</span> {b.batter}
                    </span>
                    <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
                      <span>Inn {b.innings}</span>
                      <span>·</span>
                      <span>seq #{b.seq}</span>
                    </div>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-100">{b.commentary}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                    {b.wicket && (
                      <span className="rounded bg-dangerbuzz/25 px-2 py-0.5 font-semibold text-red-200">
                        WICKET: {b.wicketType || 'Out'} ({b.dismissed || b.batter})
                      </span>
                    )}
                    {b.extraType && (
                      <span className="rounded bg-amber-400/20 px-2 py-0.5 font-semibold text-amber-200">
                        {b.extraType.replace('_', ' ')} (+{b.extras})
                      </span>
                    )}
                    <span className="text-slate-400">
                      Total on delivery: <strong className="text-slate-200">{b.totalRuns}</strong>
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};
