import {
  BallRecord,
  ChatMessageRecord,
  LeaderboardEntry,
  MatchRecord,
  MatchStatus,
  PredictionBucket,
  PredictionRecord,
  Role,
  UserRecord,
} from '../types/domain';

export class UniqueConstraintError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UniqueConstraintError';
  }
}

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

export interface UpsertMatchInput {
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
  battingFirst: 'A' | 'B';
  targetScore?: number | null;
  resultSummary?: string | null;
  startTime?: string | null;
}

export interface CreateBallInput {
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
  extraType: BallRecord['extraType'];
  totalRuns: number;
  wicket: boolean;
  wicketType: string | null;
  dismissed: string | null;
  commentary: string;
}

export interface CreatePredictionInput {
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
}

export interface ScorePredictionResult {
  scoredCount: number;
  actualRuns: number;
  actualBucket: PredictionBucket;
  results: Array<{
    userId: string;
    bucket: PredictionBucket;
    points: number;
  }>;
}

export interface DatabaseRepository {
  readonly mode: 'postgresql-prisma' | 'sqlite-local';
  init(): Promise<void>;
  close(): Promise<void>;
  ping(): Promise<boolean>;

  // Users
  createUser(input: CreateUserInput): Promise<UserRecord>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;

  // Matches
  upsertMatch(input: UpsertMatchInput): Promise<MatchRecord>;
  listMatches(): Promise<MatchRecord[]>;
  getMatchById(id: string): Promise<MatchRecord | null>;
  updateMatch(
    id: string,
    patch: Partial<Pick<MatchRecord, 'status' | 'currentInnings' | 'targetScore' | 'resultSummary' | 'oversLimit' | 'streamUrl'>>
  ): Promise<MatchRecord>;

  // Balls
  getLatestSeq(matchId: string): Promise<number>;
  insertBall(input: CreateBallInput): Promise<BallRecord>;
  getBallsSince(matchId: string, since: number, limit?: number): Promise<BallRecord[]>;
  getAllMatchBalls(matchId: string): Promise<BallRecord[]>;
  getBallsForOver(matchId: string, innings: number, over: number): Promise<BallRecord[]>;
  updateBallCommentary(matchId: string, seq: number, commentary: string): Promise<void>;
  deleteMatchBalls(matchId: string): Promise<void>;

  // Predictions
  createPrediction(input: CreatePredictionInput): Promise<PredictionRecord>;
  getUserPredictions(matchId: string, userId: string): Promise<PredictionRecord[]>;
  getOverPredictions(matchId: string, innings: number, over: number): Promise<PredictionRecord[]>;
  getAllMatchPredictions(matchId: string): Promise<PredictionRecord[]>;
  scoreOverPredictions(
    matchId: string,
    innings: number,
    over: number,
    actualRuns: number,
    actualBucket: PredictionBucket,
    pointsCalculator: (predicted: PredictionBucket, actual: PredictionBucket) => number
  ): Promise<ScorePredictionResult>;
  deleteMatchPredictions(matchId: string): Promise<void>;

  // Leaderboard
  getLeaderboard(matchId: string): Promise<LeaderboardEntry[]>;

  // Chat
  createChatMessage(userId: string, matchId: string, text: string): Promise<ChatMessageRecord>;
  getChatMessages(matchId: string, limit?: number): Promise<ChatMessageRecord[]>;
  countRecentUserMessages(userId: string, matchId: string, windowMs: number): Promise<number>;
  getRecentUserTexts(userId: string, matchId: string, windowMs: number): Promise<string[]>;
}
