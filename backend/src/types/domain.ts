export type Role = 'FAN' | 'ADMIN';
export type MatchStatus = 'UPCOMING' | 'LIVE' | 'COMPLETED';
export type PredictionBucket = '0-5' | '6-10' | '11+';
export type ExtraType = 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE' | null;

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface UserRecord extends PublicUser {
  passwordHash: string;
}

export interface MatchRecord {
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
  targetScore: number | null;
  resultSummary: string | null;
  streamUrl?: string | null;
  startTime: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BallRecord {
  id: string;
  matchId: string;
  seq: number;
  innings: number;
  over: number; // 1-based over number (over 1 = 0.1..0.6)
  ball: number; // legal ball index within over (0..6; extras keep previous count)
  isLegal: boolean;
  batter: string;
  nonStriker: string;
  bowler: string;
  runs: number; // runs off the bat (or bye/leg-bye runs stored in extras)
  extras: number;
  extraType: ExtraType;
  totalRuns: number; // runs + extras
  wicket: boolean;
  wicketType: string | null;
  dismissed: string | null;
  commentary: string;
  createdAt: string;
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

export interface ChatMessageRecord {
  id: string;
  userId: string;
  userName: string;
  userRole: Role;
  matchId: string;
  text: string;
  createdAt: string;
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

export interface ExtrasBreakdown {
  total: number;
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
}

export interface PartnershipStats {
  batter1: string;
  batter2: string;
  runs: number;
  balls: number;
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
  currentOver: number; // 1-based next or active over
  activeOverStarted: boolean; // true if >=1 ball bowled in currentOver
  runRate: number;
  extras: ExtrasBreakdown;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  fallOfWickets: Array<{ wicket: number; score: number; over: string; batter: string }>;
  recentBalls: BallRecord[];
  striker: BatterStats | null;
  nonStriker: BatterStats | null;
  currentBowler: BowlerStats | null;
  partnership: PartnershipStats | null;
}

export interface MatchSnapshot {
  match: MatchRecord;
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

export interface BallWsEvent {
  type: 'ball';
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
  wicket: boolean;
  wicketType: string | null;
  dismissed: string | null;
  extras: number;
  extraType: ExtraType;
  totalRuns: number;
  commentary: string;
  createdAt: string;
  snapshot?: MatchSnapshot;
}

export interface MatchTeamsRoster {
  teamA: string[];
  teamB: string[];
  bowlersA: string[];
  bowlersB: string[];
}

export const DEFAULT_ROSTERS: Record<string, MatchTeamsRoster> = {
  demo: {
    teamA: [
      'Rohit Sharma',
      'Virat Kohli',
      'Suryakumar Yadav',
      'Hardik Pandya',
      'Rishabh Pant',
      'Ravindra Jadeja',
      'Axar Patel',
      'Kuldeep Yadav',
      'Jasprit Bumrah',
      'Mohammed Siraj',
      'Arshdeep Singh',
    ],
    teamB: [
      'Travis Head',
      'Mitchell Marsh',
      'Steve Smith',
      'Glenn Maxwell',
      'Marcus Stoinis',
      'Josh Inglis',
      'Tim David',
      'Pat Cummins',
      'Mitchell Starc',
      'Josh Hazlewood',
      'Adam Zampa',
    ],
    bowlersA: ['Jasprit Bumrah', 'Arshdeep Singh', 'Mohammed Siraj', 'Hardik Pandya', 'Kuldeep Yadav', 'Axar Patel'],
    bowlersB: ['Mitchell Starc', 'Pat Cummins', 'Josh Hazlewood', 'Adam Zampa', 'Glenn Maxwell', 'Marcus Stoinis'],
  },
};

export function getRosterForMatch(match: MatchRecord): MatchTeamsRoster {
  if (DEFAULT_ROSTERS[match.id]) {
    return DEFAULT_ROSTERS[match.id];
  }
  return {
    teamA: Array.from({ length: 11 }, (_, i) => `${match.teamAShort} Batter ${i + 1}`),
    teamB: Array.from({ length: 11 }, (_, i) => `${match.teamBShort} Batter ${i + 1}`),
    bowlersA: Array.from({ length: 5 }, (_, i) => `${match.teamAShort} Bowler ${i + 1}`),
    bowlersB: Array.from({ length: 5 }, (_, i) => `${match.teamBShort} Bowler ${i + 1}`),
  };
}
