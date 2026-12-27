import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, MapPin, Radio, Trophy } from 'lucide-react';
import { MatchListItem } from '../types';
import { formatRelativeStart } from '../utils/format';
import { TeamCrest } from './TeamCrest';

export const MatchCard: React.FC<{ match: MatchListItem }> = ({ match }) => {
  const isLive = match.status === 'LIVE';
  const isCompleted = match.status === 'COMPLETED';
  const s = match.summary;

  return (
    <Link
      to={`/matches/${match.id}`}
      className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-700/40 bg-navy-800/90 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-limebuzz/50 hover:shadow-lime"
    >
      {isLive && (
        <div className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-limebuzz/10 blur-2xl" />
      )}

      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {match.series}
          </span>
          {isLive ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-dangerbuzz/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-dangerbuzz border border-dangerbuzz/30">
              <Radio className="h-3 w-3 live-dot" />
              Live
            </span>
          ) : isCompleted ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 border border-emerald-400/25">
              <Trophy className="h-3 w-3" />
              Result
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-cyanbuzz/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyanbuzz border border-cyanbuzz/25">
              <Calendar className="h-3 w-3" />
              {formatRelativeStart(match.startTime)}
            </span>
          )}
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <TeamCrest short={match.teamAShort} size="sm" />
              <div>
                <div className="font-display text-sm font-bold text-[#F5F7FA]">{match.teamA}</div>
                <div className="text-[11px] text-slate-400">{match.format}</div>
              </div>
            </div>
            <div className="text-right font-mono tabular-nums">
              {s && (isLive || isCompleted) ? (
                <>
                  <div className="text-base font-bold text-[#F5F7FA]">{s.innings1Score}</div>
                  <div className="text-[11px] text-slate-400">{s.innings1Overs} ov</div>
                </>
              ) : (
                <span className="text-xs text-slate-500">—</span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <TeamCrest short={match.teamBShort} size="sm" />
              <div>
                <div className="font-display text-sm font-bold text-[#F5F7FA]">{match.teamB}</div>
                <div className="text-[11px] text-slate-400">{match.oversLimit} overs</div>
              </div>
            </div>
            <div className="text-right font-mono tabular-nums">
              {s?.innings2Score ? (
                <>
                  <div className="text-base font-bold text-limebuzz">{s.innings2Score}</div>
                  <div className="text-[11px] text-slate-400">{s.innings2Overs} ov</div>
                </>
              ) : isLive && match.currentInnings === 1 ? (
                <span className="text-[11px] font-medium text-slate-400">Yet to bat</span>
              ) : (
                <span className="text-xs text-slate-500">—</span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-slate-700/40 pt-3">
        <div className="flex min-w-0 items-center gap-1.5 text-xs text-slate-400">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          <span className="truncate">
            {match.resultSummary || (isLive && s ? `CRR ${s.runRate.toFixed(2)} · ${match.venue}` : match.venue)}
          </span>
        </div>
        <span className="ml-2 inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-limebuzz transition group-hover:translate-x-0.5">
          {isLive ? 'Watch' : 'View'}
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </Link>
  );
};
