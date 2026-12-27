export type Role = 'FAN' | 'ADMIN';
export type MatchStatus = 'UPCOMING' | 'LIVE' | 'COMPLETED';
export type PredictionBucket = '0-5' | '6-10' | '11+';
export type ExtraType = 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE' | null;

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface MatchSummaryMeta {
  latestSeq: number;
  battingShort: string;
  bowlingShort: string;
  runs: number;
  wickets: number;
  oversDisplay: string;
  runRate: number;
  target: number | null;
  innings1Score: string;
  innings1Overs: string;
  innings2Score: string | null;
  innings2Overs: string | null;
}

export interface MatchListItem {
  id: string;
  name: string;
  series: string;
  venue: string;
  format: string;
  teamA: string;
  teamAShort: string;
  teamB: string;
  teamBShort: string;
  oversLimit: number;
  status: MatchStatus;
  currentInnings: number;
  targetScore: number | null;
  resultSummary: string | null;
  streamUrl?: string | null;
  startTime: string | null;
  simulatorRunning: boolean;
  summary: MatchSummaryMeta | null;
}

export interface BallEvent {
  id?: string;
  type?: 'ball';
  matchId: string;
  seq: number;
  innings: number;
  over: number;
  ball: number;
  isLegal: boolean;
  batter: string;
  nonStriker: string;
  bowler: string;
  runs: number;
  extras: number;
  extraType: ExtraType;
  totalRuns: number;
  wicket: boolean;
  wicketType: string | null;
  dismissed: string | null;
  commentary: string;
  createdAt: string;
  snapshot?: MatchSnapshot;
}

export interface BatterStats {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  out: boolean;
  dismissal: string | null;
}

export interface BowlerStats {
  name: string;
  legalBalls: number;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: number;
  wides: number;
  noBalls: number;
}

export interface InningsSummary {
  innings: number;
  battingTeam: string;
  battingShort: string;
  bowlingTeam: string;
  bowlingShort: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  oversDisplay: string;
  currentOver: number;
  activeOverStarted: boolean;
  runRate: number;
  extras: {
    total: number;
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
  };
  batters: BatterStats[];
  bowlers: BowlerStats[];
  fallOfWickets: Array<{ wicket: number; score: number; over: string; batter: string }>;
  recentBalls: BallEvent[];
  striker: BatterStats | null;
  nonStriker: BatterStats | null;
  currentBowler: BowlerStats | null;
  partnership: { batter1: string; batter2: string; runs: number; balls: number } | null;
}

export interface MatchSnapshot {
  match: Omit<MatchListItem, 'simulatorRunning' | 'summary'>;
  latestSeq: number;
  innings1: InningsSummary;
  innings2: InningsSummary | null;
  current: InningsSummary;
  target: number | null;
  runsNeeded: number | null;
  ballsRemaining: number | null;
  requiredRunRate: number | null;
  resultSummary: string | null;
  simulatorRunning: boolean;
}

export interface PredictionRecord {
  id: string;
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  points: number | null;
  scored: boolean;
  actualRuns: number | null;
  actualBucket: PredictionBucket | null;
  createdAt: string;
}

export interface PredictionDistribution {
  total: number;
  counts: Record<PredictionBucket, number>;
  percentages: Record<PredictionBucket, number>;
}

export interface PredictionsResponse {
  matchId: string;
  openInnings: number;
  openOver: number;
  isOpen: boolean;
  activeOverStarted: boolean;
  currentOver: number;
  distribution: PredictionDistribution;
  inProgressDistribution: PredictionDistribution | null;
  userPredictions: PredictionRecord[];
  userStats: {
    totalPoints: number;
    scoredCount: number;
    correctCount: number;
    accuracy: number;
  };
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  totalPoints: number;
  predictionsCount: number;
  correctPredictions: number;
  adjacentPredictions: number;
  accuracy: number;
}

export interface ChatMessage {
  id: string;
  userId: string;
  userName: string;
  userRole: Role;
  matchId: string;
  text: string;
  createdAt: string;
}

export interface HealthInfo {
  status: string;
  instanceId: string;
  database: string;
  pubsub: string;
  ai: string;
  demoSimulatorRunning: boolean;
  onlineDemoFans: number;
  timestamp: string;
}
