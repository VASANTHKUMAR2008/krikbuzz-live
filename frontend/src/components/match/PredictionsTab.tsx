import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, Lock, Sparkles, Target, Trophy } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import {
  MatchSnapshot,
  PredictionBucket,
  PredictionDistribution,
  PredictionsResponse,
} from '../../types';

const BUCKETS: Array<{ value: PredictionBucket; label: string; desc: string }> = [
  { value: '0-5', label: '0–5 Runs', desc: 'Tight over / Wicket' },
  { value: '6-10', label: '6–10 Runs', desc: 'Balanced scoring' },
  { value: '11+', label: '11+ Runs', desc: 'Big boundary over' },
];

interface PredictionsTabProps {
  matchId: string;
  snapshot: MatchSnapshot;
  liveDistribution: PredictionDistribution | null;
  onScoredRefreshKey: number;
}

export const PredictionsTab: React.FC<PredictionsTabProps> = ({
  matchId,
  snapshot,
  liveDistribution,
  onScoredRefreshKey,
}) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState<PredictionsResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadPredictions = useCallback(async () => {
    try {
      const res = await api.getPredictions(matchId);
      setData(res);
    } catch {
      // Ignore transient error
    }
  }, [matchId]);

  useEffect(() => {
    void loadPredictions();
  }, [loadPredictions, user?.id, snapshot.current.currentOver, snapshot.current.activeOverStarted, onScoredRefreshKey]);

  const openInnings = data?.openInnings ?? snapshot.match.currentInnings;
  const openOver =
    data?.openOver ??
    (snapshot.current.activeOverStarted
      ? snapshot.current.currentOver + 1
      : snapshot.current.currentOver);
  const isOpen = data?.isOpen ?? (openOver <= snapshot.match.oversLimit && snapshot.match.status !== 'COMPLETED');
  const dist = liveDistribution ?? data?.distribution ?? {
    total: 0,
    counts: { '0-5': 0, '6-10': 0, '11+': 0 },
    percentages: { '0-5': 0, '6-10': 0, '11+': 0 },
  };

  const existingOpenPred = data?.userPredictions.find(
    (p) => p.innings === openInnings && p.over === openOver
  );

  const handleSubmit = async (bucket: PredictionBucket) => {
    if (!user) {
      toast('Please log in to submit over predictions.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await api.submitPrediction(matchId, {
        innings: openInnings,
        over: openOver,
        bucket,
      });
      toast(`Locked in "${bucket} runs" for Innings ${openInnings}, Over ${openOver}!`, 'success');
      await loadPredictions();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to submit prediction', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-7">
        {/* Main predictor card */}
        <div className="rounded-2xl border border-limebuzz/25 bg-navy-800/90 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 font-display text-lg font-bold text-white">
                <Target className="h-5 w-5 text-limebuzz" />
                Predict Innings {openInnings}, Over {openOver}
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                10 pts exact bucket · 3 pts adjacent bucket · Locks automatically when the over starts
              </p>
            </div>
            {isOpen ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-limebuzz/15 px-3 py-1 text-[11px] font-bold text-limebuzz">
                <Clock className="h-3.5 w-3.5" />
                {snapshot.current.activeOverStarted
                  ? `Next over open (${6 - (snapshot.current.legalBalls % 6)} balls left)`
                  : 'Open now'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-dangerbuzz/15 px-3 py-1 text-[11px] font-bold text-dangerbuzz">
                <Lock className="h-3.5 w-3.5" />
                Closed
              </span>
            )}
          </div>

          {!user && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyanbuzz/30 bg-cyanbuzz/10 px-4 py-3 text-xs text-slate-200">
              <span>Sign in to lock predictions and climb the live fan leaderboard.</span>
              <Link
                to="/login"
                className="rounded-lg bg-limebuzz px-3 py-1.5 font-bold text-navy-950"
              >
                Login
              </Link>
            </div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {BUCKETS.map((b) => {
              const selected = existingOpenPred?.bucket === b.value;
              const disabled = !isOpen || Boolean(existingOpenPred) || submitting || !user;
              return (
                <button
                  key={b.value}
                  disabled={disabled}
                  onClick={() => handleSubmit(b.value)}
                  className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
                    selected
                      ? 'border-limebuzz bg-limebuzz/15 shadow-lime'
                      : disabled
                        ? 'cursor-not-allowed border-slate-700/40 bg-navy-900/50 opacity-70'
                        : 'border-slate-700/60 bg-navy-900 hover:border-limebuzz/60 hover:bg-navy-700/60'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="font-display text-base font-bold text-white">{b.label}</span>
                    {selected && <CheckCircle2 className="h-4 w-4 text-limebuzz" />}
                  </div>
                  <span className="mt-1 text-xs text-slate-400">{b.desc}</span>
                  <div className="mt-3 w-full">
                    <div className="mb-1 flex justify-between font-mono text-[10px] text-slate-400">
                      <span>Community</span>
                      <span>{dist.percentages[b.value]}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-navy-950">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyanbuzz to-limebuzz transition-all duration-500"
                        style={{ width: `${dist.percentages[b.value]}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {existingOpenPred && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-limebuzz/30 bg-limebuzz/10 px-3.5 py-2.5 text-xs text-limebuzz">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>
                Your pick for Over {openOver} is locked: <strong>{existingOpenPred.bucket} runs</strong>. Results calculate automatically after the 6th legal ball.
              </span>
            </div>
          )}
        </div>

        {/* Community distribution details */}
        <div className="card-surface rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-bold text-white">
              Community Poll · Over {openOver}
            </h4>
            <span className="font-mono text-xs text-slate-400">{dist.total} votes</span>
          </div>
          <div className="mt-3 space-y-2.5">
            {BUCKETS.map((b) => (
              <div key={b.value} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-slate-200">{b.label}</span>
                  <span className="font-mono text-slate-400">
                    {dist.counts[b.value]} ({dist.percentages[b.value]}%)
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-navy-950">
                  <div
                    className="h-full rounded-full bg-cyanbuzz transition-all duration-500"
                    style={{ width: `${dist.percentages[b.value]}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right column: User stats & prediction history */}
      <div className="space-y-4 lg:col-span-5">
        <div className="card-surface rounded-2xl p-5">
          <h4 className="flex items-center gap-2 font-display text-sm font-bold text-white">
            <Trophy className="h-4 w-4 text-limebuzz" />
            Your Prediction Stats
          </h4>
          <div className="mt-3 grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl bg-navy-900 p-3">
              <div className="font-mono text-xl font-bold text-limebuzz tabular-nums">
                {data?.userStats.totalPoints ?? 0}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Points</div>
            </div>
            <div className="rounded-xl bg-navy-900 p-3">
              <div className="font-mono text-xl font-bold text-cyanbuzz tabular-nums">
                {data?.userStats.correctCount ?? 0}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Exact</div>
            </div>
            <div className="rounded-xl bg-navy-900 p-3">
              <div className="font-mono text-xl font-bold text-white tabular-nums">
                {data?.userStats.accuracy ?? 0}%
              </div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Accuracy</div>
            </div>
          </div>
        </div>

        <div className="card-surface rounded-2xl p-5">
          <h4 className="mb-3 font-display text-sm font-bold text-white">Your History</h4>
          {!user ? (
            <p className="text-xs text-slate-500">Log in to track your over predictions.</p>
          ) : !data?.userPredictions.length ? (
            <p className="text-xs text-slate-500">No predictions yet. Pick the next over above!</p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {data.userPredictions.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-slate-700/40 bg-navy-900/70 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">
                      Inn {p.innings} · Over {p.over} — <span className="text-cyanbuzz">{p.bucket}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {p.scored
                        ? `Actual: ${p.actualRuns} runs (${p.actualBucket})`
                        : 'Pending over completion'}
                    </div>
                  </div>
                  <span
                    className={`rounded-lg px-2.5 py-1 font-mono font-bold tabular-nums ${
                      !p.scored
                        ? 'bg-slate-800 text-slate-400'
                        : p.points === 10
                          ? 'bg-limebuzz/20 text-limebuzz'
                          : p.points === 3
                            ? 'bg-cyanbuzz/20 text-cyanbuzz'
                            : 'bg-dangerbuzz/20 text-dangerbuzz'
                    }`}
                  >
                    {p.scored ? `+${p.points}` : '...'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
