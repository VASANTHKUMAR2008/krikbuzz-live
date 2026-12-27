import { useCallback, useEffect, useRef, useState } from 'react';
import { api, buildWsUrl, getCachedSnapshot, setCachedSnapshot } from '../services/api';
import {
  BallEvent,
  ChatMessage,
  LeaderboardEntry,
  MatchSnapshot,
  PredictionDistribution,
} from '../types';

export type WsStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

interface UseLiveMatchOptions {
  matchId: string;
  onWicket?: (ball: BallEvent) => void;
  onPredictionScored?: (payload: { over: number; actualRuns: number; actualBucket: string }) => void;
}

export function useLiveMatch({ matchId, onWicket, onPredictionScored }: UseLiveMatchOptions) {
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(() => getCachedSnapshot(matchId));
  const [balls, setBalls] = useState<BallEvent[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [distribution, setDistribution] = useState<PredictionDistribution | null>(null);
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [wsStatus, setWsStatus] = useState<WsStatus>('connecting');
  const [lastSeq, setLastSeq] = useState<number>(0);
  const [replayedCount, setReplayedCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastEventPulse, setLastEventPulse] = useState<BallEvent | null>(null);

  const lastSeqRef = useRef<number>(0);
  const seenSeqsRef = useRef<Set<number>>(new Set());
  const onWicketRef = useRef(onWicket);
  const onScoredRef = useRef(onPredictionScored);
  onWicketRef.current = onWicket;
  onScoredRef.current = onPredictionScored;

  const refreshSnapshot = useCallback(async () => {
    const snap = await api.getMatch(matchId);
    setSnapshot(snap);
    setCachedSnapshot(matchId, snap);
    return snap;
  }, [matchId]);

  const refreshLeaderboard = useCallback(async () => {
    const res = await api.getLeaderboard(matchId);
    setLeaderboard(res.leaderboard);
    return res.leaderboard;
  }, [matchId]);

  useEffect(() => {
    let active = true;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    seenSeqsRef.current = new Set();
    lastSeqRef.current = 0;
    setLastSeq(0);
    setReplayedCount(0);
    setLoading(true);
    setError(null);
    setBalls([]);
    setMessages([]);
    setLeaderboard([]);

    const connectWs = (sinceSeq: number | null) => {
      if (!active) return;
      setWsStatus(attempt > 0 ? 'reconnecting' : 'connecting');

      const url = buildWsUrl(matchId, sinceSeq);
      ws = new WebSocket(url);

      ws.onopen = () => {
        if (!active) return;
        attempt = 0;
        setWsStatus('live');
      };

      ws.onmessage = (event) => {
        if (!active) return;
        try {
          const payload = JSON.parse(event.data as string) as Record<string, unknown>;
          const type = String(payload.type || '');

          if (type === 'ball') {
            const ball = payload as unknown as BallEvent;
            if (seenSeqsRef.current.has(ball.seq)) {
              return; // Strict deduplication on client side too
            }
            seenSeqsRef.current.add(ball.seq);

            if (ball.seq > lastSeqRef.current) {
              lastSeqRef.current = ball.seq;
              setLastSeq(ball.seq);
            }

            setBalls((prev) => {
              const next = [...prev, ball].sort((a, b) => a.seq - b.seq);
              return next.slice(-250);
            });

            if (ball.snapshot) {
              setSnapshot(ball.snapshot);
              setCachedSnapshot(matchId, ball.snapshot);
            } else {
              void refreshSnapshot().catch(() => {});
            }

            if (attempt > 0) {
              setReplayedCount((c) => c + 1);
            }

            setLastEventPulse(ball);
            if (ball.wicket && onWicketRef.current) {
              onWicketRef.current(ball);
            }
            return;
          }

          if (type === 'commentary_update') {
            const seq = Number(payload.seq);
            const commentary = String(payload.commentary || '');
            setBalls((prev) =>
              prev.map((b) => (b.seq === seq ? { ...b, commentary } : b))
            );
            return;
          }

          if (type === 'chat') {
            const msg = payload.message as ChatMessage | undefined;
            if (msg) {
              setMessages((prev) =>
                prev.some((m) => m.id === msg.id) ? prev : [...prev.slice(-149), msg]
              );
            }
            return;
          }

          if (type === 'presence') {
            if (typeof payload.onlineCount === 'number') {
              setOnlineCount(payload.onlineCount);
            }
            return;
          }

          if (type === 'connected') {
            if (typeof payload.onlineCount === 'number') {
              setOnlineCount(payload.onlineCount);
            }
            if (typeof payload.lastSeq === 'number' && payload.lastSeq > lastSeqRef.current) {
              lastSeqRef.current = payload.lastSeq;
              setLastSeq(payload.lastSeq);
            }
            return;
          }

          if (type === 'leaderboard') {
            const list = payload.leaderboard as LeaderboardEntry[] | undefined;
            if (Array.isArray(list)) setLeaderboard(list);
            return;
          }

          if (type === 'prediction_update') {
            const dist = payload.distribution as PredictionDistribution | undefined;
            if (dist) setDistribution(dist);
            return;
          }

          if (type === 'prediction_scored') {
            const list = payload.leaderboard as LeaderboardEntry[] | undefined;
            if (Array.isArray(list)) setLeaderboard(list);
            if (onScoredRef.current) {
              onScoredRef.current({
                over: Number(payload.over),
                actualRuns: Number(payload.actualRuns),
                actualBucket: String(payload.actualBucket || ''),
              });
            }
            return;
          }

          if (type === 'stream_updated') {
            const nextUrl = typeof payload.streamUrl === 'string' ? payload.streamUrl : null;
            setSnapshot((prev) =>
              prev
                ? { ...prev, match: { ...prev.match, streamUrl: nextUrl } }
                : prev
            );
            return;
          }

          if (type === 'match_reset' || type === 'innings_change' || type === 'match_cycle') {
            if (payload.snapshot) {
              const snap = payload.snapshot as MatchSnapshot;
              setSnapshot(snap);
              setCachedSnapshot(matchId, snap);
            } else {
              void refreshSnapshot().catch(() => {});
            }
          }
        } catch {
          // Ignore malformed WS frames
        }
      };

      ws.onclose = () => {
        if (!active) return;
        attempt += 1;
        setWsStatus(attempt > 5 ? 'offline' : 'reconnecting');
        const delay = Math.min(5000, 600 * Math.pow(1.5, Math.min(attempt, 5)));
        reconnectTimer = setTimeout(() => {
          // Always reconnect using our authoritative lastSeq cursor for gap-free replay
          connectWs(lastSeqRef.current);
        }, delay);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    const bootstrap = async () => {
      try {
        const [snap, ballsRes, chatRes, lbRes] = await Promise.all([
          api.getMatch(matchId),
          api.getBalls(matchId, 0, 200),
          api.getChat(matchId, 60),
          api.getLeaderboard(matchId),
        ]);
        if (!active) return;

        setSnapshot(snap);
        setCachedSnapshot(matchId, snap);

        const initialBalls = ballsRes.balls || [];
        for (const b of initialBalls) {
          seenSeqsRef.current.add(b.seq);
          if (b.seq > lastSeqRef.current) lastSeqRef.current = b.seq;
        }
        setBalls(initialBalls);
        setLastSeq(lastSeqRef.current);
        setMessages(chatRes.messages || []);
        setOnlineCount(chatRes.onlineCount || 1);
        setLeaderboard(lbRes.leaderboard || []);
        setLoading(false);

        connectWs(lastSeqRef.current);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load match data.');
        setLoading(false);
        // Still try WS in case transient REST glitch occurred
        connectWs(lastSeqRef.current);
      }
    };

    void bootstrap();

    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, [matchId, refreshSnapshot]);

  return {
    snapshot,
    balls,
    messages,
    setMessages,
    leaderboard,
    distribution,
    setDistribution,
    onlineCount,
    wsStatus,
    lastSeq,
    replayedCount,
    loading,
    error,
    lastEventPulse,
    refreshSnapshot,
    refreshLeaderboard,
  };
}
