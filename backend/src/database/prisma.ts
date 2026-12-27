import { Prisma, PrismaClient } from '@prisma/client';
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
import {
  CreateBallInput,
  CreatePredictionInput,
  CreateUserInput,
  DatabaseRepository,
  ScorePredictionResult,
  UniqueConstraintError,
  UpsertMatchInput,
} from './repository';

function mapUser(row: {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: string;
  createdAt: Date;
}): UserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.passwordHash,
    role: row.role as Role,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapMatch(row: {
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
  status: string;
  currentInnings: number;
  battingFirst: string;
  targetScore: number | null;
  resultSummary: string | null;
  streamUrl: string | null;
  startTime: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): MatchRecord {
  return {
    id: row.id,
    name: row.name,
    series: row.series,
    venue: row.venue,
    format: row.format,
    teamA: row.teamA,
    teamAShort: row.teamAShort,
    teamB: row.teamB,
    teamBShort: row.teamBShort,
    oversLimit: row.oversLimit,
    status: row.status as MatchStatus,
    currentInnings: row.currentInnings,
    battingFirst: row.battingFirst === 'B' ? 'B' : 'A',
    targetScore: row.targetScore,
    resultSummary: row.resultSummary,
    streamUrl: row.streamUrl,
    startTime: row.startTime ? row.startTime.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapBall(row: {
  id: string;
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
  extraType: string | null;
  totalRuns: number;
  wicket: boolean;
  wicketType: string | null;
  dismissed: string | null;
  commentary: string;
  createdAt: Date;
}): BallRecord {
  return {
    id: row.id,
    matchId: row.matchId,
    seq: row.seq,
    innings: row.innings,
    over: row.over,
    ball: row.ball,
    isLegal: row.isLegal,
    batter: row.batter,
    nonStriker: row.nonStriker,
    bowler: row.bowler,
    runs: row.runs,
    extras: row.extras,
    extraType: (row.extraType || null) as BallRecord['extraType'],
    totalRuns: row.totalRuns,
    wicket: row.wicket,
    wicketType: row.wicketType,
    dismissed: row.dismissed,
    commentary: row.commentary,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapPrediction(row: {
  id: string;
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: string;
  points: number | null;
  scored: boolean;
  actualRuns: number | null;
  actualBucket: string | null;
  createdAt: Date;
}): PredictionRecord {
  return {
    id: row.id,
    userId: row.userId,
    matchId: row.matchId,
    innings: row.innings,
    over: row.over,
    bucket: row.bucket as PredictionBucket,
    points: row.points,
    scored: row.scored,
    actualRuns: row.actualRuns,
    actualBucket: row.actualBucket ? (row.actualBucket as PredictionBucket) : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function isPrismaUniqueError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

export class PrismaRepository implements DatabaseRepository {
  readonly mode = 'postgresql-prisma' as const;
  private prisma: PrismaClient;

  constructor(databaseUrl: string) {
    this.prisma = new PrismaClient({
      datasources: { db: { url: databaseUrl } },
    });
  }

  async init(): Promise<void> {
    await this.prisma.$connect();
    await this.prisma.$queryRaw`SELECT 1`;
  }

  async close(): Promise<void> {
    await this.prisma.$disconnect();
  }

  async ping(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }

  async createUser(input: CreateUserInput): Promise<UserRecord> {
    try {
      const row = await this.prisma.user.create({
        data: {
          name: input.name,
          email: input.email.toLowerCase(),
          passwordHash: input.passwordHash,
          role: input.role,
        },
      });
      return mapUser(row);
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        throw new UniqueConstraintError('An account with this email already exists.');
      }
      throw err;
    }
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    return row ? mapUser(row) : null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { id } });
    return row ? mapUser(row) : null;
  }

  async upsertMatch(input: UpsertMatchInput): Promise<MatchRecord> {
    const row = await this.prisma.match.upsert({
      where: { id: input.id },
      update: {},
      create: {
        id: input.id,
        name: input.name,
        series: input.series,
        venue: input.venue,
        format: input.format,
        teamA: input.teamA,
        teamAShort: input.teamAShort,
        teamB: input.teamB,
        teamBShort: input.teamBShort,
        oversLimit: input.oversLimit,
        status: input.status,
        currentInnings: input.currentInnings,
        battingFirst: input.battingFirst,
        targetScore: input.targetScore ?? null,
        resultSummary: input.resultSummary ?? null,
        startTime: input.startTime ? new Date(input.startTime) : null,
      },
    });
    return mapMatch(row);
  }

  async listMatches(): Promise<MatchRecord[]> {
    const rows = await this.prisma.match.findMany({ orderBy: [{ createdAt: 'asc' }] });
    const order: Record<string, number> = { LIVE: 0, UPCOMING: 1, COMPLETED: 2 };
    return rows.map(mapMatch).sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));
  }

  async getMatchById(id: string): Promise<MatchRecord | null> {
    const row = await this.prisma.match.findUnique({ where: { id } });
    return row ? mapMatch(row) : null;
  }

  async updateMatch(
    id: string,
    patch: Partial<Pick<MatchRecord, 'status' | 'currentInnings' | 'targetScore' | 'resultSummary' | 'oversLimit' | 'streamUrl'>>
  ): Promise<MatchRecord> {
    const row = await this.prisma.match.update({
      where: { id },
      data: patch,
    });
    return mapMatch(row);
  }

  async getLatestSeq(matchId: string): Promise<number> {
    const agg = await this.prisma.ball.aggregate({
      where: { matchId },
      _max: { seq: true },
    });
    return agg._max.seq ?? 0;
  }

  async insertBall(input: CreateBallInput): Promise<BallRecord> {
    try {
      const row = await this.prisma.ball.create({
        data: {
          matchId: input.matchId,
          seq: input.seq,
          innings: input.innings,
          over: input.over,
          ball: input.ball,
          isLegal: input.isLegal,
          batter: input.batter,
          nonStriker: input.nonStriker,
          bowler: input.bowler,
          runs: input.runs,
          extras: input.extras,
          extraType: input.extraType,
          totalRuns: input.totalRuns,
          wicket: input.wicket,
          wicketType: input.wicketType,
          dismissed: input.dismissed,
          commentary: input.commentary,
        },
      });
      return mapBall(row);
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        throw new UniqueConstraintError(`Duplicate ball seq ${input.seq} for match ${input.matchId}`);
      }
      throw err;
    }
  }

  async getBallsSince(matchId: string, since: number, limit?: number): Promise<BallRecord[]> {
    const rows = await this.prisma.ball.findMany({
      where: { matchId, seq: { gt: since } },
      orderBy: { seq: 'asc' },
      ...(limit && limit > 0 ? { take: limit } : {}),
    });
    return rows.map(mapBall);
  }

  async getAllMatchBalls(matchId: string): Promise<BallRecord[]> {
    const rows = await this.prisma.ball.findMany({
      where: { matchId },
      orderBy: { seq: 'asc' },
    });
    return rows.map(mapBall);
  }

  async getBallsForOver(matchId: string, innings: number, over: number): Promise<BallRecord[]> {
    const rows = await this.prisma.ball.findMany({
      where: { matchId, innings, over },
      orderBy: { seq: 'asc' },
    });
    return rows.map(mapBall);
  }

  async updateBallCommentary(matchId: string, seq: number, commentary: string): Promise<void> {
    await this.prisma.ball.updateMany({
      where: { matchId, seq },
      data: { commentary },
    });
  }

  async deleteMatchBalls(matchId: string): Promise<void> {
    await this.prisma.ball.deleteMany({ where: { matchId } });
  }

  async createPrediction(input: CreatePredictionInput): Promise<PredictionRecord> {
    try {
      const row = await this.prisma.prediction.create({
        data: {
          userId: input.userId,
          matchId: input.matchId,
          innings: input.innings,
          over: input.over,
          bucket: input.bucket,
          scored: false,
        },
      });
      return mapPrediction(row);
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        throw new UniqueConstraintError('You have already submitted a prediction for this over.');
      }
      throw err;
    }
  }

  async getUserPredictions(matchId: string, userId: string): Promise<PredictionRecord[]> {
    const rows = await this.prisma.prediction.findMany({
      where: { matchId, userId },
      orderBy: [{ innings: 'desc' }, { over: 'desc' }],
    });
    return rows.map(mapPrediction);
  }

  async getOverPredictions(matchId: string, innings: number, over: number): Promise<PredictionRecord[]> {
    const rows = await this.prisma.prediction.findMany({
      where: { matchId, innings, over },
    });
    return rows.map(mapPrediction);
  }

  async getAllMatchPredictions(matchId: string): Promise<PredictionRecord[]> {
    const rows = await this.prisma.prediction.findMany({
      where: { matchId },
      orderBy: [{ innings: 'desc' }, { over: 'desc' }],
    });
    return rows.map(mapPrediction);
  }

  async scoreOverPredictions(
    matchId: string,
    innings: number,
    over: number,
    actualRuns: number,
    actualBucket: PredictionBucket,
    pointsCalculator: (predicted: PredictionBucket, actual: PredictionBucket) => number
  ): Promise<ScorePredictionResult> {
    return this.prisma.$transaction(async (tx) => {
      const pending = await tx.prediction.findMany({
        where: { matchId, innings, over, scored: false },
      });

      const results: ScorePredictionResult['results'] = [];
      for (const row of pending) {
        const predicted = row.bucket as PredictionBucket;
        const points = pointsCalculator(predicted, actualBucket);
        await tx.prediction.update({
          where: { id: row.id },
          data: { points, scored: true, actualRuns, actualBucket },
        });
        results.push({ userId: row.userId, bucket: predicted, points });
      }

      return {
        scoredCount: results.length,
        actualRuns,
        actualBucket,
        results,
      };
    });
  }

  async deleteMatchPredictions(matchId: string): Promise<void> {
    await this.prisma.prediction.deleteMany({ where: { matchId } });
  }

  async getLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
    const rows = await this.prisma.prediction.findMany({
      where: { matchId },
      include: { user: { select: { id: true, name: true } } },
    });

    const stats = new Map<
      string,
      { userId: string; username: string; totalPoints: number; predictionsCount: number; correct: number; adjacent: number }
    >();

    for (const row of rows) {
      const cur = stats.get(row.userId) || {
        userId: row.userId,
        username: row.user.name,
        totalPoints: 0,
        predictionsCount: 0,
        correct: 0,
        adjacent: 0,
      };
      if (row.scored) {
        const pts = row.points ?? 0;
        cur.totalPoints += pts;
        cur.predictionsCount += 1;
        if (pts === 10) cur.correct += 1;
        if (pts === 3) cur.adjacent += 1;
      }
      stats.set(row.userId, cur);
    }

    return Array.from(stats.values())
      .sort((a, b) => b.totalPoints - a.totalPoints || b.correct - a.correct || a.username.localeCompare(b.username))
      .map((entry, idx) => ({
        rank: idx + 1,
        userId: entry.userId,
        username: entry.username,
        totalPoints: entry.totalPoints,
        predictionsCount: entry.predictionsCount,
        correctPredictions: entry.correct,
        adjacentPredictions: entry.adjacent,
        accuracy: entry.predictionsCount > 0 ? Math.round((entry.correct / entry.predictionsCount) * 1000) / 10 : 0,
      }));
  }

  async createChatMessage(userId: string, matchId: string, text: string): Promise<ChatMessageRecord> {
    const row = await this.prisma.chatMessage.create({
      data: { userId, matchId, text },
      include: { user: { select: { name: true, role: true } } },
    });
    return {
      id: row.id,
      userId: row.userId,
      userName: row.user.name,
      userRole: row.user.role as Role,
      matchId: row.matchId,
      text: row.text,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async getChatMessages(matchId: string, limit = 50): Promise<ChatMessageRecord[]> {
    const rows = await this.prisma.chatMessage.findMany({
      where: { matchId },
      include: { user: { select: { name: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.reverse().map((row) => ({
      id: row.id,
      userId: row.userId,
      userName: row.user.name,
      userRole: row.user.role as Role,
      matchId: row.matchId,
      text: row.text,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async countRecentUserMessages(userId: string, matchId: string, windowMs: number): Promise<number> {
    return this.prisma.chatMessage.count({
      where: {
        userId,
        matchId,
        createdAt: { gte: new Date(Date.now() - windowMs) },
      },
    });
  }

  async getRecentUserTexts(userId: string, matchId: string, windowMs: number): Promise<string[]> {
    const rows = await this.prisma.chatMessage.findMany({
      where: {
        userId,
        matchId,
        createdAt: { gte: new Date(Date.now() - windowMs) },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: { text: true },
    });
    return rows.map((r) => r.text);
  }
}
