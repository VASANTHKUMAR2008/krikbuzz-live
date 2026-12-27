import React, { useEffect, useState } from 'react';
import { Award, Sparkles, TrendingUp, Zap } from 'lucide-react';
import { BallEvent, MatchSnapshot } from '../../types';
import { api } from '../../services/api';
import { BallBadge } from '../BallBadge';
import { PlayerAvatar } from '../PlayerAvatar';

interface OverviewTabProps {
  snapshot: MatchSnapshot;
  balls: BallEvent[];
  onSwitchTab: (tab: string) => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({ snapshot, balls, onSwitchTab }) => {
  const [summary, setSummary] = useState<{ title: string; highlights: string[] } | null>(null);
  const cur = snapshot.current;

  useEffect(() => {
    api
      .getSummary(snapshot.match.id)
      .then((res) => setSummary(res))
      .catch(() => {});
  }, [snapshot.match.id, snapshot.latestSeq]);

  const boundaries = cur.batters.reduce((sum, b) => sum + b.fours, 0);
  const sixes = cur.batters.reduce((sum, b) => sum + b.sixes, 0);
  const dotBalls = balls.filter(
    (b) => b.innings === cur.innings && b.isLegal && b.totalRuns === 0 && !b.wicket
  ).length;

  const topBatters = [...cur.batters].sort((a, b) => b.runs - a.runs).slice(0, 4);
  const topBowlers = [...cur.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs).slice(0, 4);

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left column: AI summary + live metrics */}
      <div className="space-y-5 lg:col-span-8">
        <div className="rounded-2xl border border-limebuzz/25 bg-gradient-to-br from-[#122026] via-navy-800 to-navy-900 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-limebuzz">
              <Sparkles className="h-4 w-4" />
              AI Innings Highlights
            </div>
            <span className="rounded-full bg-limebuzz/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-limebuzz">
              DB Grounded
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">{summary?.title || `${cur.battingTeam} — Innings ${cur.innings}`}</p>
          <ul className="mt-3 space-y-2.5">
            {(summary?.highlights || ['Live match updates streaming automatically from the simulator.']).map(
              (line, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 rounded-xl border border-slate-700/40 bg-navy-950/50 px-3.5 py-2.5 text-sm text-slate-200"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-limebuzz/20 font-mono text-[11px] font-bold text-limebuzz">
                    {idx + 1}
                  </span>
                  <span>{line}</span>
                </li>
              )
            )}
          </ul>
        </div>

        {/* Stat tiles */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="card-surface rounded-2xl p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Fours</div>
            <div className="mt-1 font-mono text-2xl font-bold text-cyanbuzz tabular-nums">{boundaries}</div>
          </div>
          <div className="card-surface rounded-2xl p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Sixes</div>
            <div className="mt-1 font-mono text-2xl font-bold text-limebuzz tabular-nums">{sixes}</div>
          </div>
          <div className="card-surface rounded-2xl p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Dot Balls</div>
            <div className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">{dotBalls}</div>
          </div>
          <div className="card-surface rounded-2xl p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Extras</div>
            <div className="mt-1 font-mono text-2xl font-bold text-amber-300 tabular-nums">{cur.extras.total}</div>
          </div>
        </div>

        {/* Top performers */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="card-surface rounded-2xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                <TrendingUp className="h-4 w-4 text-limebuzz" />
                Top Batters
              </h3>
              <button
                onClick={() => onSwitchTab('scorecard')}
                className="text-xs font-medium text-cyanbuzz hover:underline"
              >
                Full card
              </button>
            </div>
            <div className="space-y-2.5">
              {topBatters.length === 0 ? (
                <p className="text-xs text-slate-500">No batting data yet.</p>
              ) : (
                topBatters.map((b) => (
                  <div key={b.name} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PlayerAvatar
                        name={b.name}
                        teamShort={cur.battingShort}
                        role="batter"
                        size="xs"
                        active={!b.out}
                      />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-slate-100">
                          {b.name} {!b.out && <span className="text-limebuzz">*</span>}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {b.fours}×4 · {b.sixes}×6 · SR {b.strikeRate}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 font-mono font-bold text-white tabular-nums">
                      {b.runs} <span className="font-normal text-slate-400">({b.balls})</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="card-surface rounded-2xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                <Award className="h-4 w-4 text-cyanbuzz" />
                Top Bowlers
              </h3>
              <button
                onClick={() => onSwitchTab('scorecard')}
                className="text-xs font-medium text-cyanbuzz hover:underline"
              >
                Full card
              </button>
            </div>
            <div className="space-y-2.5">
              {topBowlers.length === 0 ? (
                <p className="text-xs text-slate-500">No bowling data yet.</p>
              ) : (
                topBowlers.map((bw) => (
                  <div key={bw.name} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PlayerAvatar
                        name={bw.name}
                        teamShort={cur.bowlingShort}
                        role="bowler"
                        size="xs"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-slate-100">{bw.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {bw.overs} ov · Econ {bw.economy}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 font-mono font-bold text-cyanbuzz tabular-nums">
                      {bw.wickets}/{bw.runs}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right column: latest commentary & quick actions */}
      <div className="space-y-4 lg:col-span-4">
        <div className="card-surface rounded-2xl p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
              <Zap className="h-4 w-4 text-limebuzz" />
              Latest Deliveries
            </h3>
            <button
              onClick={() => onSwitchTab('commentary')}
              className="text-xs font-medium text-limebuzz hover:underline"
            >
              View all
            </button>
          </div>
          <div className="space-y-2.5">
            {balls.length === 0 ? (
              <p className="text-xs text-slate-500">Waiting for deliveries...</p>
            ) : (
              [...balls]
                .reverse()
                .slice(0, 5)
                .map((b) => (
                  <div
                    key={b.seq}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-700/35 bg-navy-900/70 p-2.5"
                  >
                    <BallBadge ball={b} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                        <span>
                          {b.over - 1}.{b.ball}
                        </span>
                        <span>#{b.seq}</span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-200">{b.commentary}</p>
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => onSwitchTab('predictions')}
            className="rounded-2xl border border-limebuzz/30 bg-limebuzz/10 p-4 text-left transition hover:bg-limebuzz/15"
          >
            <div className="font-display text-sm font-bold text-limebuzz">Predict Over</div>
            <div className="mt-0.5 text-[11px] text-slate-300">Win up to 10 pts</div>
          </button>
          <button
            onClick={() => onSwitchTab('ask')}
            className="rounded-2xl border border-cyanbuzz/30 bg-cyanbuzz/10 p-4 text-left transition hover:bg-cyanbuzz/15"
          >
            <div className="font-display text-sm font-bold text-cyanbuzz">Ask the Match</div>
            <div className="mt-0.5 text-[11px] text-slate-300">Zero hallucinations</div>
          </button>
        </div>
      </div>
    </div>
  );
};
