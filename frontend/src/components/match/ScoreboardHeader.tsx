import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, BellOff, Flame, Play, Radio, RotateCcw, SkipForward, Square, Users, Wifi, WifiOff } from 'lucide-react';
import { BallEvent, MatchSnapshot } from '../../types';
import { WsStatus } from '../../hooks/useLiveMatch';
import { BallBadge } from '../BallBadge';
import { PlayerAvatar } from '../PlayerAvatar';
import { TeamCrest } from '../TeamCrest';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

interface ScoreboardHeaderProps {
  snapshot: MatchSnapshot;
  wsStatus: WsStatus;
  lastSeq: number;
  onlineCount: number;
  lastEventPulse: BallEvent | null;
  wicketAlertsEnabled: boolean;
  onToggleWicketAlerts: () => void;
  onRefresh: () => Promise<unknown>;
}

export const ScoreboardHeader: React.FC<ScoreboardHeaderProps> = ({
  snapshot,
  wsStatus,
  lastSeq,
  onlineCount,
  lastEventPulse,
  wicketAlertsEnabled,
  onToggleWicketAlerts,
  onRefresh,
}) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [adminBusy, setAdminBusy] = useState(false);

  const cur = snapshot.current;
  const isLive = snapshot.match.status === 'LIVE';
  const showEventBanner =
    lastEventPulse &&
    (lastEventPulse.wicket || lastEventPulse.runs === 4 || lastEventPulse.runs === 6);

  const handleSim = async (action: 'start' | 'stop' | 'step' | 'reset') => {
    setAdminBusy(true);
    try {
      await api.simulate(snapshot.match.id, action);
      await onRefresh();
      toast(`Simulator action "${action}" executed`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Simulation control failed', 'error');
    } finally {
      setAdminBusy(false);
    }
  };

  const wsBadge =
    wsStatus === 'live'
      ? { label: 'LIVE WS', cls: 'bg-limebuzz/15 text-limebuzz border-limebuzz/40', icon: <Wifi className="h-3 w-3" /> }
      : wsStatus === 'reconnecting'
        ? { label: 'REPLAYING...', cls: 'bg-amber-400/15 text-amber-300 border-amber-400/40', icon: <Radio className="h-3 w-3 animate-pulse" /> }
        : wsStatus === 'connecting'
          ? { label: 'CONNECTING', cls: 'bg-cyanbuzz/15 text-cyanbuzz border-cyanbuzz/35', icon: <Radio className="h-3 w-3 animate-pulse" /> }
          : { label: 'OFFLINE', cls: 'bg-dangerbuzz/15 text-dangerbuzz border-dangerbuzz/40', icon: <WifiOff className="h-3 w-3" /> };

  return (
    <section className="relative overflow-hidden rounded-3xl border border-slate-700/50 bg-navy-900 shadow-2xl">
      {/* Ambient stadium glow */}
      <div className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-limebuzz/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-16 top-0 h-64 w-64 rounded-full bg-cyanbuzz/10 blur-3xl" />

      {/* Top meta ribbon */}
      <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-navy-950/60 px-5 py-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="font-semibold uppercase tracking-wider text-slate-300">
            {snapshot.match.series}
          </span>
          <span className="text-slate-600">•</span>
          <span className="text-slate-400">{snapshot.match.venue}</span>
          <span className="rounded bg-navy-800 px-2 py-0.5 font-mono text-[10px] font-bold text-cyanbuzz">
            {snapshot.match.format}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold ${wsBadge.cls}`}>
            {wsBadge.icon}
            {wsBadge.label}
            <span className="text-slate-300">#{lastSeq}</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-700/60 bg-navy-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
            <Users className="h-3 w-3 text-limebuzz" />
            {onlineCount} live
          </span>
          <button
            onClick={onToggleWicketAlerts}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
              wicketAlertsEnabled
                ? 'border-limebuzz/40 bg-limebuzz/15 text-limebuzz'
                : 'border-slate-700/60 bg-navy-800 text-slate-400 hover:text-white'
            }`}
            title="Toggle wicket push notifications"
          >
            {wicketAlertsEnabled ? <Bell className="h-3 w-3" /> : <BellOff className="h-3 w-3" />}
            Alerts
          </button>
        </div>
      </div>

      {/* Main scoreboard */}
      <div className="relative px-5 py-6 sm:px-7">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          {/* Batting Team Score */}
          <div className="lg:col-span-5">
            <div className="flex items-center gap-4">
              <TeamCrest short={cur.battingShort} size="lg" />
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
                    {cur.battingTeam}
                  </h1>
                  {isLive && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-dangerbuzz/20 px-2 py-0.5 text-[10px] font-bold uppercase text-dangerbuzz">
                      <span className="h-1.5 w-1.5 rounded-full bg-dangerbuzz live-dot" />
                      Inn {cur.innings}
                    </span>
                  )}
                </div>

                <div className="mt-1 flex items-baseline gap-3 font-mono tabular-nums">
                  <motion.span
                    key={`${cur.runs}-${cur.wickets}`}
                    initial={{ scale: 1.06, color: '#B7F34A' }}
                    animate={{ scale: 1, color: '#F5F7FA' }}
                    transition={{ duration: 0.35 }}
                    className="text-4xl font-extrabold tracking-tight sm:text-5xl"
                  >
                    {cur.runs}/{cur.wickets}
                  </motion.span>
                  <span className="text-base font-semibold text-slate-300">
                    ({cur.oversDisplay} ov)
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="rounded-lg bg-navy-800 px-2.5 py-1 text-slate-300">
                CRR <strong className="text-limebuzz">{cur.runRate.toFixed(2)}</strong>
              </span>
              {snapshot.requiredRunRate !== null && (
                <span className="rounded-lg bg-navy-800 px-2.5 py-1 text-slate-300">
                  RRR <strong className="text-cyanbuzz">{snapshot.requiredRunRate.toFixed(2)}</strong>
                </span>
              )}
              {snapshot.target !== null && (
                <span className="rounded-lg bg-navy-800 px-2.5 py-1 text-slate-300">
                  Target <strong className="text-white">{snapshot.target}</strong>
                </span>
              )}
              {snapshot.ballsRemaining !== null && isLive && (
                <span className="rounded-lg bg-navy-800 px-2.5 py-1 text-slate-300">
                  Left <strong className="text-white">{snapshot.ballsRemaining} balls</strong>
                </span>
              )}
            </div>
          </div>

          {/* VS / Equation / Moment Banner */}
          <div className="flex flex-col items-start justify-center lg:col-span-3 lg:items-center">
            <div className="flex items-center gap-3">
              <span className="rounded-full border border-slate-700 bg-navy-800 px-3 py-1 font-display text-xs font-bold text-slate-400">
                VS
              </span>
              <TeamCrest short={cur.bowlingShort} size="sm" />
              <span className="font-display text-sm font-bold text-slate-200">
                {cur.bowlingTeam}
              </span>
            </div>

            {snapshot.innings2 && (
              <div className="mt-2 font-mono text-xs text-slate-400">
                {snapshot.innings1.battingShort}: {snapshot.innings1.runs}/{snapshot.innings1.wickets} ({snapshot.innings1.oversDisplay})
              </div>
            )}

            <div className="mt-2 text-xs font-semibold text-limebuzz">
              {snapshot.resultSummary
                ? snapshot.resultSummary
                : snapshot.target !== null && snapshot.runsNeeded !== null
                  ? `${cur.battingShort} need ${snapshot.runsNeeded} off ${snapshot.ballsRemaining} balls`
                  : `1st Innings · ${snapshot.match.oversLimit} overs limit`}
            </div>

            <AnimatePresence mode="wait">
              {showEventBanner && (
                <motion.div
                  key={lastEventPulse.seq}
                  initial={{ opacity: 0, y: 8, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8 }}
                  className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider ${
                    lastEventPulse.wicket
                      ? 'bg-dangerbuzz text-white shadow-danger'
                      : lastEventPulse.runs === 6
                        ? 'bg-limebuzz text-navy-950 shadow-lime'
                        : 'bg-cyanbuzz text-navy-950 shadow-cyan'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" />
                  {lastEventPulse.wicket
                    ? `WICKET! ${lastEventPulse.dismissed || lastEventPulse.batter}`
                    : lastEventPulse.runs === 6
                      ? `SIX! ${lastEventPulse.batter}`
                      : `FOUR! ${lastEventPulse.batter}`}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Active Players Mini Broadcast Card */}
          <div className="rounded-2xl border border-slate-700/40 bg-navy-800/80 p-4 lg:col-span-4">
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <PlayerAvatar
                    name={cur.striker?.name || 'Batter'}
                    teamShort={cur.battingShort}
                    role="batter"
                    size="sm"
                    active
                  />
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-white">
                      {cur.striker?.name || '—'} <span className="text-limebuzz">*</span>
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-limebuzz">On Strike</div>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-sm font-bold text-limebuzz tabular-nums">
                  {cur.striker ? `${cur.striker.runs} (${cur.striker.balls})` : '—'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <PlayerAvatar
                    name={cur.nonStriker?.name || 'Batter'}
                    teamShort={cur.battingShort}
                    role="batter"
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-200">{cur.nonStriker?.name || '—'}</div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-500">Non-Striker</div>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-sm text-slate-200 tabular-nums">
                  {cur.nonStriker ? `${cur.nonStriker.runs} (${cur.nonStriker.balls})` : '—'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-slate-700/50 pt-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <PlayerAvatar
                    name={cur.currentBowler?.name || 'Bowler'}
                    teamShort={cur.bowlingShort}
                    role="bowler"
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-cyanbuzz">{cur.currentBowler?.name || '—'}</div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-500">Bowler</div>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-xs font-semibold text-slate-200 tabular-nums">
                  {cur.currentBowler
                    ? `${cur.currentBowler.wickets}/${cur.currentBowler.runs} (${cur.currentBowler.overs})`
                    : '—'}
                </span>
              </div>

              {cur.partnership && (
                <div className="flex items-center justify-between rounded-lg bg-navy-900/70 px-2.5 py-1.5 text-[11px] text-slate-400">
                  <span>Partnership</span>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {cur.partnership.runs} runs ({cur.partnership.balls} balls)
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Recent balls strip */}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-4">
          <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Recent Balls
          </span>
          {cur.recentBalls.length === 0 ? (
            <span className="text-xs text-slate-500">Waiting for first delivery...</span>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {cur.recentBalls.slice(-10).map((b) => (
                <BallBadge key={b.seq} ball={b} size="sm" />
              ))}
            </div>
          )}
        </div>

        {/* Admin quick simulator bar */}
        {user?.role === 'ADMIN' && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyanbuzz/30 bg-cyanbuzz/5 px-3.5 py-2 text-xs">
            <span className="font-semibold text-cyanbuzz">
              Admin Controls · Simulator {snapshot.simulatorRunning ? 'Running' : 'Paused'}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                disabled={adminBusy}
                onClick={() => handleSim('start')}
                className="inline-flex items-center gap-1 rounded-lg bg-limebuzz/20 px-2.5 py-1 font-semibold text-limebuzz transition hover:bg-limebuzz/30 disabled:opacity-50"
              >
                <Play className="h-3 w-3" /> Start
              </button>
              <button
                disabled={adminBusy}
                onClick={() => handleSim('stop')}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 py-1 font-semibold text-amber-300 transition hover:bg-amber-400/30 disabled:opacity-50"
              >
                <Square className="h-3 w-3" /> Pause
              </button>
              <button
                disabled={adminBusy}
                onClick={() => handleSim('step')}
                className="inline-flex items-center gap-1 rounded-lg bg-cyanbuzz/20 px-2.5 py-1 font-semibold text-cyanbuzz transition hover:bg-cyanbuzz/30 disabled:opacity-50"
              >
                <SkipForward className="h-3 w-3" /> Step Ball
              </button>
              <button
                disabled={adminBusy}
                onClick={() => handleSim('reset')}
                className="inline-flex items-center gap-1 rounded-lg bg-dangerbuzz/20 px-2.5 py-1 font-semibold text-dangerbuzz transition hover:bg-dangerbuzz/30 disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
