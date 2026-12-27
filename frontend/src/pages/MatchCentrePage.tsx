import React, { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Bot, ClipboardList, LayoutDashboard, MessageSquare, Radio, Target } from 'lucide-react';
import { useLiveMatch } from '../hooks/useLiveMatch';
import { useToast } from '../context/ToastContext';
import { BallEvent } from '../types';
import { ScoreboardHeader } from '../components/match/ScoreboardHeader';
import { LiveVideoPlayer } from '../components/match/LiveVideoPlayer';
import { OverviewTab } from '../components/match/OverviewTab';
import { CommentaryTab } from '../components/match/CommentaryTab';
import { ScorecardTab } from '../components/match/ScorecardTab';
import { PredictionsTab } from '../components/match/PredictionsTab';
import { FanChatTab } from '../components/match/FanChatTab';
import { AskAITab } from '../components/match/AskAITab';

type TabId = 'overview' | 'commentary' | 'scorecard' | 'predictions' | 'chat' | 'ask';

const TABS: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'commentary', label: 'Commentary', icon: <Radio className="h-4 w-4" /> },
  { id: 'scorecard', label: 'Scorecard', icon: <ClipboardList className="h-4 w-4" /> },
  { id: 'predictions', label: 'Predictions', icon: <Target className="h-4 w-4" /> },
  { id: 'chat', label: 'Fan Chat', icon: <MessageSquare className="h-4 w-4" /> },
  { id: 'ask', label: 'Ask AI', icon: <Bot className="h-4 w-4" /> },
];

export const MatchCentrePage: React.FC = () => {
  const { id = 'demo' } = useParams<{ id: string }>();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [wicketAlerts, setWicketAlerts] = useState(false);
  const [scoredKey, setScoredKey] = useState(0);

  const handleWicket = useCallback(
    (ball: BallEvent) => {
      toast(`WICKET! ${ball.dismissed || ball.batter} out (${ball.wicketType || 'Out'})`, 'error');
      if (wicketAlerts && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification('Krikbuzz Live — WICKET!', {
          body: `${ball.bowler} dismissed ${ball.dismissed || ball.batter} (${ball.wicketType || 'Out'})`,
        });
      }
    },
    [toast, wicketAlerts]
  );

  const handlePredictionScored = useCallback(
    (payload: { over: number; actualRuns: number; actualBucket: string }) => {
      setScoredKey((k) => k + 1);
      toast(`Over ${payload.over} completed: ${payload.actualRuns} runs (${payload.actualBucket}). Leaderboard updated!`, 'info');
    },
    [toast]
  );

  const live = useLiveMatch({
    matchId: id,
    onWicket: handleWicket,
    onPredictionScored: handlePredictionScored,
  });

  const toggleWicketAlerts = async () => {
    if (!wicketAlerts) {
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          toast('In-app wicket alerts enabled (browser notifications declined).', 'info');
        }
      }
      setWicketAlerts(true);
      toast('Wicket alerts enabled!', 'success');
    } else {
      setWicketAlerts(false);
      toast('Wicket alerts muted.', 'info');
    }
  };

  if (live.loading && !live.snapshot) {
    return (
      <div className="space-y-5">
        <div className="h-56 animate-pulse rounded-3xl bg-navy-800/70" />
        <div className="h-12 animate-pulse rounded-2xl bg-navy-800/70" />
        <div className="h-72 animate-pulse rounded-2xl bg-navy-800/70" />
      </div>
    );
  }

  if (!live.snapshot) {
    return (
      <div className="card-surface mx-auto max-w-lg rounded-3xl p-8 text-center">
        <h2 className="font-display text-xl font-bold text-white">Match Unavailable</h2>
        <p className="mt-2 text-sm text-slate-400">
          {live.error || 'Could not load this match. Please check that the backend is running.'}
        </p>
        <Link
          to="/matches"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-limebuzz px-5 py-2.5 text-sm font-bold text-navy-950"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Matches
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <Link
          to="/matches"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition hover:text-limebuzz"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Matches
        </Link>
        {live.error && (
          <span className="rounded-full bg-amber-400/15 px-3 py-0.5 text-[11px] font-medium text-amber-300">
            Showing cached scorecard (reconnecting...)
          </span>
        )}
      </div>

      <LiveVideoPlayer
        matchId={id}
        matchName={live.snapshot.match.name}
        serverStreamUrl={live.snapshot.match.streamUrl}
        onlineCount={live.onlineCount}
        onStreamSaved={live.refreshSnapshot}
      />

      <ScoreboardHeader
        snapshot={live.snapshot}
        wsStatus={live.wsStatus}
        lastSeq={live.lastSeq}
        onlineCount={live.onlineCount}
        lastEventPulse={live.lastEventPulse}
        wicketAlertsEnabled={wicketAlerts}
        onToggleWicketAlerts={() => void toggleWicketAlerts()}
        onRefresh={live.refreshSnapshot}
      />

      {/* Tabs bar */}
      <div
        className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-700/40 bg-navy-900/90 p-1.5"
        role="tablist"
        aria-label="Match centre sections"
      >
        {TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
                active
                  ? 'bg-limebuzz text-navy-950 shadow-lime'
                  : 'text-slate-300 hover:bg-navy-800 hover:text-white'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Active tab view */}
      <div>
        {activeTab === 'overview' && (
          <OverviewTab
            snapshot={live.snapshot}
            balls={live.balls}
            onSwitchTab={(tab) => setActiveTab(tab as TabId)}
          />
        )}
        {activeTab === 'commentary' && <CommentaryTab balls={live.balls} />}
        {activeTab === 'scorecard' && <ScorecardTab snapshot={live.snapshot} />}
        {activeTab === 'predictions' && (
          <PredictionsTab
            matchId={id}
            snapshot={live.snapshot}
            liveDistribution={live.distribution}
            onScoredRefreshKey={scoredKey}
          />
        )}
        {activeTab === 'chat' && (
          <FanChatTab
            matchId={id}
            messages={live.messages}
            setMessages={live.setMessages}
            onlineCount={live.onlineCount}
          />
        )}
        {activeTab === 'ask' && <AskAITab matchId={id} />}
      </div>
    </div>
  );
};
