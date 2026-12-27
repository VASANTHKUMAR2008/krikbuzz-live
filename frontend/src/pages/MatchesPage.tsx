import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../services/api';
import { MatchCard } from '../components/MatchCard';
import { MatchStatus } from '../types';

type FilterTab = 'ALL' | MatchStatus;

export const MatchesPage: React.FC = () => {
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const { data, isLoading, error } = useQuery({
    queryKey: ['matches'],
    queryFn: api.listMatches,
    refetchInterval: 4000,
  });

  const matches = (data?.matches || []).filter((m) =>
    filter === 'ALL' ? true : m.status === filter
  );

  const tabs: Array<{ id: FilterTab; label: string }> = [
    { id: 'ALL', label: 'All Fixtures' },
    { id: 'LIVE', label: 'Live Now' },
    { id: 'UPCOMING', label: 'Upcoming' },
    { id: 'COMPLETED', label: 'Completed' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Matches</h1>
          <p className="mt-1 text-sm text-slate-400">
            Real-time fixtures, live streams, and completed scorecards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setFilter(t.id)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                filter === t.id
                  ? 'bg-limebuzz text-navy-950'
                  : 'border border-slate-700/60 bg-navy-800 text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-dangerbuzz/40 bg-dangerbuzz/10 p-4 text-sm text-red-200">
          Unable to load matches. Please ensure the backend server is running.
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-56 animate-pulse rounded-2xl bg-navy-800/70" />
          ))}
        </div>
      ) : matches.length === 0 ? (
        <div className="card-surface rounded-2xl p-12 text-center text-sm text-slate-400">
          No matches found in this category.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {matches.map((m) => (
            <MatchCard key={m.id} match={m} />
          ))}
        </div>
      )}
    </div>
  );
};
