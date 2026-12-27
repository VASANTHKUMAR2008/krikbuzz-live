import {
  BallEvent,
  ChatMessage,
  HealthInfo,
  LeaderboardEntry,
  MatchListItem,
  MatchSnapshot,
  PredictionBucket,
  PredictionDistribution,
  PredictionRecord,
  PredictionsResponse,
  User,
} from '../types';

const TOKEN_KEY = 'krikbuzz_token';
const SNAPSHOT_CACHE_PREFIX = 'krikbuzz_snapshot_';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly data?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage issues
  }
}

export function getCachedSnapshot(matchId: string): MatchSnapshot | null {
  try {
    const raw = localStorage.getItem(`${SNAPSHOT_CACHE_PREFIX}${matchId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MatchSnapshot;
    if (!parsed || !parsed.match || !parsed.current) {
      localStorage.removeItem(`${SNAPSHOT_CACHE_PREFIX}${matchId}`);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setCachedSnapshot(matchId: string, snapshot: MatchSnapshot): void {
  try {
    localStorage.setItem(`${SNAPSHOT_CACHE_PREFIX}${matchId}`, JSON.stringify(snapshot));
  } catch {
    // Ignore quota errors
  }
}

export function buildWsUrl(matchId: string, since: number | null): string {
  const configured = (import.meta.env.VITE_WS_URL || '').replace(/\/$/, '');
  let base: string;
  if (configured) {
    base = configured;
  } else {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    base = `${protocol}//${window.location.host}`;
  }
  const params = new URLSearchParams({ matchId });
  if (since !== null && since >= 0) {
    params.set('since', String(since));
  }
  return `${base}/ws?${params.toString()}`;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new ApiError(
      'Backend API is not connected on this deployment.',
      res.status === 200 ? 503 : res.status,
      { backendDisconnected: true }
    );
  }

  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!data) {
    throw new ApiError('Invalid JSON response from server.', 502, { backendDisconnected: true });
  }
  if (!res.ok) {
    throw new ApiError(
      String(data.error || `Request failed (${res.status})`),
      res.status,
      data
    );
  }
  return data as T;
}

export const api = {
  health: () => request<HealthInfo>('/api/health'),

  signup: (payload: { name: string; email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: () => request<{ user: User }>('/api/auth/me'),

  listMatches: () => request<{ matches: MatchListItem[] }>('/api/matches'),

  getMatch: async (matchId: string) => {
    const snap = await request<MatchSnapshot>(`/api/matches/${encodeURIComponent(matchId)}`);
    if (!snap || !snap.match || !snap.current) {
      throw new ApiError('Incomplete match snapshot received.', 502, { backendDisconnected: true });
    }
    setCachedSnapshot(matchId, snap);
    return snap;
  },

  getBalls: (matchId: string, since = 0, limit = 150) =>
    request<{ balls: BallEvent[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}&limit=${limit}`
    ),

  getSummary: (matchId: string) =>
    request<{ title: string; highlights: string[]; generatedAt: string }>(
      `/api/matches/${encodeURIComponent(matchId)}/summary`
    ),

  getPredictions: (matchId: string) =>
    request<PredictionsResponse>(`/api/matches/${encodeURIComponent(matchId)}/predictions`),

  submitPrediction: (matchId: string, payload: { innings: number; over: number; bucket: PredictionBucket }) =>
    request<{ prediction: PredictionRecord; distribution: PredictionDistribution }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  getLeaderboard: (matchId: string) =>
    request<{ matchId: string; leaderboard: LeaderboardEntry[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/leaderboard`
    ),

  getChat: (matchId: string, limit = 60) =>
    request<{ matchId: string; messages: ChatMessage[]; onlineCount: number }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat?limit=${limit}`
    ),

  sendChat: (matchId: string, text: string) =>
    request<{ message: ChatMessage }>(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  askMatch: (matchId: string, question: string) =>
    request<{
      answer: string;
      grounded: boolean;
      refusal: boolean;
      intent: string;
      poweredBy: string;
      sources: string[];
    }>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  simulate: (matchId: string, action: 'start' | 'stop' | 'step' | 'reset' | 'new_innings') =>
    request<{ status: string; running?: boolean; snapshot?: MatchSnapshot; ball?: BallEvent }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulate`,
      { method: 'POST', body: JSON.stringify({ action }) }
    ),

  setStreamUrl: (matchId: string, streamUrl: string | null) =>
    request<{ matchId: string; streamUrl: string | null; snapshot: MatchSnapshot }>(
      `/api/matches/${encodeURIComponent(matchId)}/stream`,
      { method: 'POST', body: JSON.stringify({ streamUrl }) }
    ),
};
