import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Medal, Trophy } from 'lucide-react';
import { api } from '../services/api';
import { getInitials } from '../utils/format';

export const LeaderboardPage: React.FC = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['leaderboard', 'demo'],
    queryFn: () => api.getLeaderboard('demo'),
    refetchInterval: 4000,
  });

  const entries = data?.leaderboard || [];
  const top3 = entries.slice(0, 3);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 font-display text-3xl font-bold text-white">
            <Trophy className="h-7 w-7 text-limebuzz" />
            Live Prediction Leaderboard
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Updated automatically after every completed over in India vs Australia (demo).
          </p>
        </div>
        <Link
          to="/matches/demo"
          className="inline-flex items-center gap-1.5 rounded-xl bg-limebuzz px-4 py-2 text-xs font-bold text-navy-950"
        >
          Make a Prediction <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {top3.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-3">
          {top3.map((e, i) => (
            <div
              key={e.userId}
              className={`rounded-2xl border p-5 text-center ${
                i === 0
                  ? 'border-limebuzz/50 bg-gradient-to-b from-limebuzz/15 to-navy-800 shadow-lime'
                  : 'border-slate-700/50 bg-navy-800/80'
              }`}
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-navy-900 text-sm font-extrabold text-limebuzz border border-limebuzz/40">
                {getInitials(e.username)}
              </div>
              <div className="mt-2 inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Medal className="h-3.5 w-3.5" /> Rank #{e.rank}
              </div>
              <div className="mt-1 font-display text-lg font-bold text-white">{e.username}</div>
              <div className="mt-2 font-mono text-3xl font-extrabold text-limebuzz tabular-nums">
                {e.totalPoints} <span className="text-xs font-normal text-slate-400">pts</span>
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {e.correctPredictions} exact · {e.accuracy}% accuracy
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-700/50 bg-navy-800/85">
        {isLoading ? (
          <div className="h-48 animate-pulse" />
        ) : entries.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-400">
            No scored predictions yet. Join the live match centre and predict the next over!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-700/50 bg-navy-900/70 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-3">Rank</th>
                  <th className="px-5 py-3">Fan</th>
                  <th className="px-3 py-3 text-right">Points</th>
                  <th className="px-3 py-3 text-right">Correct</th>
                  <th className="px-3 py-3 text-right">Played</th>
                  <th className="px-5 py-3 text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {entries.map((e) => (
                  <tr key={e.userId} className="hover:bg-navy-700/30">
                    <td className="px-5 py-3 font-mono font-bold text-slate-300">#{e.rank}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-cyanbuzz border border-slate-700">
                          {getInitials(e.username)}
                        </span>
                        <span className="font-semibold text-white">{e.username}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-extrabold text-limebuzz tabular-nums">
                      {e.totalPoints}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-white tabular-nums">
                      {e.correctPredictions}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-slate-400 tabular-nums">
                      {e.predictionsCount}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-cyanbuzz tabular-nums">
                      {e.accuracy.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
