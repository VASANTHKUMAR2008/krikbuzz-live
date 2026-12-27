import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { DatabaseSync as NodeDatabaseSync } from 'node:sqlite';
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

function mapUser(row: Record<string, unknown>): UserRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    passwordHash: String(row.passwordHash),
    role: row.role as Role,
    createdAt: String(row.createdAt),
  };
}

function mapMatch(row: Record<string, unknown>): MatchRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    series: String(row.series),
    venue: String(row.venue),
    format: String(row.format),
    teamA: String(row.teamA),
    teamAShort: String(row.teamAShort),
    teamB: String(row.teamB),
    teamBShort: String(row.teamBShort),
    oversLimit: Number(row.oversLimit),
    status: row.status as MatchStatus,
    currentInnings: Number(row.currentInnings),
    battingFirst: (row.battingFirst === 'B' ? 'B' : 'A'),
    targetScore: row.targetScore === null || row.targetScore === undefined ? null : Number(row.targetScore),
    resultSummary: row.resultSummary ? String(row.resultSummary) : null,
    streamUrl: row.streamUrl ? String(row.streamUrl) : null,
    startTime: row.startTime ? String(row.startTime) : null,
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
  };
}

function mapBall(row: Record<string, unknown>): BallRecord {
  return {
    id: String(row.id),
    matchId: String(row.matchId),
    seq: Number(row.seq),
    innings: Number(row.innings),
    over: Number(row.over),
    ball: Number(row.ball),
    isLegal: Number(row.isLegal) === 1,
    batter: String(row.batter),
    nonStriker: String(row.nonStriker || ''),
    bowler: String(row.bowler),
    runs: Number(row.runs),
    extras: Number(row.extras),
    extraType: (row.extraType ? String(row.extraType) : null) as BallRecord['extraType'],
    totalRuns: Number(row.totalRuns),
    wicket: Number(row.wicket) === 1,
    wicketType: row.wicketType ? String(row.wicketType) : null,
    dismissed: row.dismissed ? String(row.dismissed) : null,
    commentary: String(row.commentary || ''),
    createdAt: String(row.createdAt),
  };
}

function mapPrediction(row: Record<string, unknown>): PredictionRecord {
  return {
    id: String(row.id),
    userId: String(row.userId),
    matchId: String(row.matchId),
    innings: Number(row.innings),
    over: Number(row.over),
    bucket: String(row.bucket) as PredictionBucket,
    points: row.points === null || row.points === undefined ? null : Number(row.points),
    scored: Number(row.scored) === 1,
    actualRuns: row.actualRuns === null || row.actualRuns === undefined ? null : Number(row.actualRuns),
    actualBucket: row.actualBucket ? (String(row.actualBucket) as PredictionBucket) : null,
    createdAt: String(row.createdAt),
  };
}

function isUniqueError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('UNIQUE constraint failed') || msg.includes('PRIMARY KEY');
}

export class SqliteRepository implements DatabaseRepository {
  readonly mode = 'sqlite-local' as const;
  private db: NodeDatabaseSync | null = null;

  constructor(private readonly dbPath: string) {}

  async init(): Promise<void> {
    // Load node:sqlite lazily so Node 20/22 cloud hosts using PostgreSQL never crash on import
    const { DatabaseSync } = require('node:sqlite') as { DatabaseSync: typeof NodeDatabaseSync };
    if (this.dbPath !== ':memory:') {
      const dir = path.dirname(this.dbPath);
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA busy_timeout = 5000;');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        passwordHash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'FAN' CHECK (role IN ('FAN', 'ADMIN')),
        createdAt TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

      CREATE TABLE IF NOT EXISTS matches (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        series TEXT NOT NULL,
        venue TEXT NOT NULL,
        format TEXT NOT NULL,
        teamA TEXT NOT NULL,
        teamAShort TEXT NOT NULL,
        teamB TEXT NOT NULL,
        teamBShort TEXT NOT NULL,
        oversLimit INTEGER NOT NULL DEFAULT 20,
        status TEXT NOT NULL DEFAULT 'UPCOMING' CHECK (status IN ('UPCOMING', 'LIVE', 'COMPLETED')),
        currentInnings INTEGER NOT NULL DEFAULT 1,
        battingFirst TEXT NOT NULL DEFAULT 'A',
        targetScore INTEGER,
        resultSummary TEXT,
        streamUrl TEXT,
        startTime TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_matches_status ON matches(status);

      CREATE TABLE IF NOT EXISTS balls (
        id TEXT PRIMARY KEY,
        matchId TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        seq INTEGER NOT NULL,
        innings INTEGER NOT NULL,
        over INTEGER NOT NULL,
        ball INTEGER NOT NULL,
        isLegal INTEGER NOT NULL DEFAULT 1,
        batter TEXT NOT NULL,
        nonStriker TEXT NOT NULL DEFAULT '',
        bowler TEXT NOT NULL,
        runs INTEGER NOT NULL DEFAULT 0,
        extras INTEGER NOT NULL DEFAULT 0,
        extraType TEXT,
        totalRuns INTEGER NOT NULL DEFAULT 0,
        wicket INTEGER NOT NULL DEFAULT 0,
        wicketType TEXT,
        dismissed TEXT,
        commentary TEXT NOT NULL DEFAULT '',
        createdAt TEXT NOT NULL,
        UNIQUE(matchId, seq)
      );
      CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls(matchId, seq);
      CREATE INDEX IF NOT EXISTS idx_balls_match_over ON balls(matchId, innings, over);

      CREATE TABLE IF NOT EXISTS predictions (
        id TEXT PRIMARY KEY,
        userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        matchId TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        innings INTEGER NOT NULL,
        over INTEGER NOT NULL,
        bucket TEXT NOT NULL,
        points INTEGER,
        scored INTEGER NOT NULL DEFAULT 0,
        actualRuns INTEGER,
        actualBucket TEXT,
        createdAt TEXT NOT NULL,
        UNIQUE(userId, matchId, innings, over)
      );
      CREATE INDEX IF NOT EXISTS idx_predictions_match_over ON predictions(matchId, innings, over);
      CREATE INDEX IF NOT EXISTS idx_predictions_match_user ON predictions(matchId, userId);

      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        matchId TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        text TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_chat_match_created ON chat_messages(matchId, createdAt);
      CREATE INDEX IF NOT EXISTS idx_chat_user_created ON chat_messages(userId, createdAt);
    `);

    // Safe migration for existing SQLite files created before streamUrl column existed
    const cols = this.conn().prepare('PRAGMA table_info(matches)').all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === 'streamUrl')) {
      this.conn().exec('ALTER TABLE matches ADD COLUMN streamUrl TEXT;');
    }
  }

  private conn(): NodeDatabaseSync {
    if (!this.db) throw new Error('SQLite database not initialized');
    return this.db;
  }

  async close(): Promise<void> {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  async ping(): Promise<boolean> {
    try {
      const row = this.conn().prepare('SELECT 1 as ok').get() as { ok?: number } | undefined;
      return row?.ok === 1;
    } catch {
      return false;
    }
  }

  async createUser(input: CreateUserInput): Promise<UserRecord> {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    try {
      this.conn()
        .prepare(
          'INSERT INTO users (id, name, email, passwordHash, role, createdAt) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(id, input.name, input.email.toLowerCase(), input.passwordHash, input.role, createdAt);
    } catch (err) {
      if (isUniqueError(err)) {
        throw new UniqueConstraintError('An account with this email already exists.');
      }
      throw err;
    }
    return {
      id,
      name: input.name,
      email: input.email.toLowerCase(),
      passwordHash: input.passwordHash,
      role: input.role,
      createdAt,
    };
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const row = this.conn()
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(email.toLowerCase()) as Record<string, unknown> | undefined;
    return row ? mapUser(row) : null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const row = this.conn()
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return row ? mapUser(row) : null;
  }

  async upsertMatch(input: UpsertMatchInput): Promise<MatchRecord> {
    const existing = await this.getMatchById(input.id);
    if (existing) return existing;

    const now = new Date().toISOString();
    this.conn()
      .prepare(
        `INSERT INTO matches (
          id, name, series, venue, format, teamA, teamAShort, teamB, teamBShort,
          oversLimit, status, currentInnings, battingFirst, targetScore, resultSummary,
          startTime, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.id,
        input.name,
        input.series,
        input.venue,
        input.format,
        input.teamA,
        input.teamAShort,
        input.teamB,
        input.teamBShort,
        input.oversLimit,
        input.status,
        input.currentInnings,
        input.battingFirst,
        input.targetScore ?? null,
        input.resultSummary ?? null,
        input.startTime ?? null,
        now,
        now
      );

    return (await this.getMatchById(input.id))!;
  }

  async listMatches(): Promise<MatchRecord[]> {
    const rows = this.conn()
      .prepare(
        `SELECT * FROM matches
         ORDER BY CASE status WHEN 'LIVE' THEN 0 WHEN 'UPCOMING' THEN 1 ELSE 2 END, createdAt ASC`
      )
      .all() as Array<Record<string, unknown>>;
    return rows.map(mapMatch);
  }

  async getMatchById(id: string): Promise<MatchRecord | null> {
    const row = this.conn()
      .prepare('SELECT * FROM matches WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return row ? mapMatch(row) : null;
  }

  async updateMatch(
    id: string,
    patch: Partial<Pick<MatchRecord, 'status' | 'currentInnings' | 'targetScore' | 'resultSummary' | 'oversLimit' | 'streamUrl'>>
  ): Promise<MatchRecord> {
    const current = await this.getMatchById(id);
    if (!current) throw new Error(`Match ${id} not found`);
    const next = {
      status: patch.status ?? current.status,
      currentInnings: patch.currentInnings ?? current.currentInnings,
      targetScore: patch.targetScore !== undefined ? patch.targetScore : current.targetScore,
      resultSummary: patch.resultSummary !== undefined ? patch.resultSummary : current.resultSummary,
      streamUrl: patch.streamUrl !== undefined ? patch.streamUrl : (current.streamUrl ?? null),
      oversLimit: patch.oversLimit ?? current.oversLimit,
      updatedAt: new Date().toISOString(),
    };
    this.conn()
      .prepare(
        `UPDATE matches SET status = ?, currentInnings = ?, targetScore = ?, resultSummary = ?, streamUrl = ?, oversLimit = ?, updatedAt = ?
         WHERE id = ?`
      )
      .run(
        next.status,
        next.currentInnings,
        next.targetScore,
        next.resultSummary,
        next.streamUrl,
        next.oversLimit,
        next.updatedAt,
        id
      );
    return (await this.getMatchById(id))!;
  }

  async getLatestSeq(matchId: string): Promise<number> {
    const row = this.conn()
      .prepare('SELECT MAX(seq) as maxSeq FROM balls WHERE matchId = ?')
      .get(matchId) as { maxSeq: number | null } | undefined;
    return row?.maxSeq ? Number(row.maxSeq) : 0;
  }

  async insertBall(input: CreateBallInput): Promise<BallRecord> {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    try {
      this.conn()
        .prepare(
          `INSERT INTO balls (
            id, matchId, seq, innings, over, ball, isLegal, batter, nonStriker, bowler,
            runs, extras, extraType, totalRuns, wicket, wicketType, dismissed, commentary, createdAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          input.matchId,
          input.seq,
          input.innings,
          input.over,
          input.ball,
          input.isLegal ? 1 : 0,
          input.batter,
          input.nonStriker,
          input.bowler,
          input.runs,
          input.extras,
          input.extraType,
          input.totalRuns,
          input.wicket ? 1 : 0,
          input.wicketType,
          input.dismissed,
          input.commentary,
          createdAt
        );
    } catch (err) {
      if (isUniqueError(err)) {
        throw new UniqueConstraintError(`Duplicate ball seq ${input.seq} for match ${input.matchId}`);
      }
      throw err;
    }

    return {
      id,
      ...input,
      createdAt,
    };
  }

  async getBallsSince(matchId: string, since: number, limit?: number): Promise<BallRecord[]> {
    const sql =
      limit && limit > 0
        ? 'SELECT * FROM balls WHERE matchId = ? AND seq > ? ORDER BY seq ASC LIMIT ?'
        : 'SELECT * FROM balls WHERE matchId = ? AND seq > ? ORDER BY seq ASC';
    const rows = (
      limit && limit > 0
        ? this.conn().prepare(sql).all(matchId, since, limit)
        : this.conn().prepare(sql).all(matchId, since)
    ) as Array<Record<string, unknown>>;
    return rows.map(mapBall);
  }

  async getAllMatchBalls(matchId: string): Promise<BallRecord[]> {
    const rows = this.conn()
      .prepare('SELECT * FROM balls WHERE matchId = ? ORDER BY seq ASC')
      .all(matchId) as Array<Record<string, unknown>>;
    return rows.map(mapBall);
  }

  async getBallsForOver(matchId: string, innings: number, over: number): Promise<BallRecord[]> {
    const rows = this.conn()
      .prepare('SELECT * FROM balls WHERE matchId = ? AND innings = ? AND over = ? ORDER BY seq ASC')
      .all(matchId, innings, over) as Array<Record<string, unknown>>;
    return rows.map(mapBall);
  }

  async updateBallCommentary(matchId: string, seq: number, commentary: string): Promise<void> {
    this.conn()
      .prepare('UPDATE balls SET commentary = ? WHERE matchId = ? AND seq = ?')
      .run(commentary, matchId, seq);
  }

  async deleteMatchBalls(matchId: string): Promise<void> {
    this.conn().prepare('DELETE FROM balls WHERE matchId = ?').run(matchId);
  }

  async createPrediction(input: CreatePredictionInput): Promise<PredictionRecord> {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    try {
      this.conn()
        .prepare(
          `INSERT INTO predictions (id, userId, matchId, innings, over, bucket, points, scored, actualRuns, actualBucket, createdAt)
           VALUES (?, ?, ?, ?, ?, ?, NULL, 0, NULL, NULL, ?)`
        )
        .run(id, input.userId, input.matchId, input.innings, input.over, input.bucket, createdAt);
    } catch (err) {
      if (isUniqueError(err)) {
        throw new UniqueConstraintError('You have already submitted a prediction for this over.');
      }
      throw err;
    }

    return {
      id,
      userId: input.userId,
      matchId: input.matchId,
      innings: input.innings,
      over: input.over,
      bucket: input.bucket,
      points: null,
      scored: false,
      actualRuns: null,
      actualBucket: null,
      createdAt,
    };
  }

  async getUserPredictions(matchId: string, userId: string): Promise<PredictionRecord[]> {
    const rows = this.conn()
      .prepare('SELECT * FROM predictions WHERE matchId = ? AND userId = ? ORDER BY innings DESC, over DESC')
      .all(matchId, userId) as Array<Record<string, unknown>>;
    return rows.map(mapPrediction);
  }

  async getOverPredictions(matchId: string, innings: number, over: number): Promise<PredictionRecord[]> {
    const rows = this.conn()
      .prepare('SELECT * FROM predictions WHERE matchId = ? AND innings = ? AND over = ?')
      .all(matchId, innings, over) as Array<Record<string, unknown>>;
    return rows.map(mapPrediction);
  }

  async getAllMatchPredictions(matchId: string): Promise<PredictionRecord[]> {
    const rows = this.conn()
      .prepare('SELECT * FROM predictions WHERE matchId = ? ORDER BY innings DESC, over DESC')
      .all(matchId) as Array<Record<string, unknown>>;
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
    const db = this.conn();
    const results: ScorePredictionResult['results'] = [];
    db.exec('BEGIN IMMEDIATE');
    try {
      const pendingRows = db
        .prepare('SELECT * FROM predictions WHERE matchId = ? AND innings = ? AND over = ? AND scored = 0')
        .all(matchId, innings, over) as Array<Record<string, unknown>>;

      const updateStmt = db.prepare(
        'UPDATE predictions SET points = ?, scored = 1, actualRuns = ?, actualBucket = ? WHERE id = ?'
      );

      for (const row of pendingRows) {
        const predicted = String(row.bucket) as PredictionBucket;
        const points = pointsCalculator(predicted, actualBucket);
        updateStmt.run(points, actualRuns, actualBucket, String(row.id));
        results.push({
          userId: String(row.userId),
          bucket: predicted,
          points,
        });
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return {
      scoredCount: results.length,
      actualRuns,
      actualBucket,
      results,
    };
  }

  async deleteMatchPredictions(matchId: string): Promise<void> {
    this.conn().prepare('DELETE FROM predictions WHERE matchId = ?').run(matchId);
  }

  async getLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
    const rows = this.conn()
      .prepare(
        `SELECT
           u.id as userId,
           u.name as username,
           COALESCE(SUM(CASE WHEN p.scored = 1 THEN p.points ELSE 0 END), 0) as totalPoints,
           SUM(CASE WHEN p.scored = 1 THEN 1 ELSE 0 END) as predictionsCount,
           SUM(CASE WHEN p.scored = 1 AND p.points = 10 THEN 1 ELSE 0 END) as correctPredictions,
           SUM(CASE WHEN p.scored = 1 AND p.points = 3 THEN 1 ELSE 0 END) as adjacentPredictions
         FROM predictions p
         JOIN users u ON u.id = p.userId
         WHERE p.matchId = ?
         GROUP BY u.id, u.name
         ORDER BY totalPoints DESC, correctPredictions DESC, username ASC`
      )
      .all(matchId) as Array<Record<string, unknown>>;

    return rows.map((row, idx) => {
      const predictionsCount = Number(row.predictionsCount || 0);
      const correctPredictions = Number(row.correctPredictions || 0);
      return {
        rank: idx + 1,
        userId: String(row.userId),
        username: String(row.username),
        totalPoints: Number(row.totalPoints || 0),
        predictionsCount,
        correctPredictions,
        adjacentPredictions: Number(row.adjacentPredictions || 0),
        accuracy: predictionsCount > 0 ? Math.round((correctPredictions / predictionsCount) * 1000) / 10 : 0,
      };
    });
  }

  async createChatMessage(userId: string, matchId: string, text: string): Promise<ChatMessageRecord> {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    this.conn()
      .prepare('INSERT INTO chat_messages (id, userId, matchId, text, createdAt) VALUES (?, ?, ?, ?, ?)')
      .run(id, userId, matchId, text, createdAt);

    const user = await this.findUserById(userId);
    return {
      id,
      userId,
      userName: user?.name || 'Cricket Fan',
      userRole: user?.role || 'FAN',
      matchId,
      text,
      createdAt,
    };
  }

  async getChatMessages(matchId: string, limit = 50): Promise<ChatMessageRecord[]> {
    const rows = this.conn()
      .prepare(
        `SELECT c.id, c.userId, u.name as userName, u.role as userRole, c.matchId, c.text, c.createdAt
         FROM chat_messages c
         JOIN users u ON u.id = c.userId
         WHERE c.matchId = ?
         ORDER BY c.createdAt DESC
         LIMIT ?`
      )
      .all(matchId, limit) as Array<Record<string, unknown>>;

    return rows.reverse().map((row) => ({
      id: String(row.id),
      userId: String(row.userId),
      userName: String(row.userName),
      userRole: row.userRole as Role,
      matchId: String(row.matchId),
      text: String(row.text),
      createdAt: String(row.createdAt),
    }));
  }

  async countRecentUserMessages(userId: string, matchId: string, windowMs: number): Promise<number> {
    const since = new Date(Date.now() - windowMs).toISOString();
    const row = this.conn()
      .prepare('SELECT COUNT(*) as cnt FROM chat_messages WHERE userId = ? AND matchId = ? AND createdAt >= ?')
      .get(userId, matchId, since) as { cnt?: number } | undefined;
    return Number(row?.cnt || 0);
  }

  async getRecentUserTexts(userId: string, matchId: string, windowMs: number): Promise<string[]> {
    const since = new Date(Date.now() - windowMs).toISOString();
    const rows = this.conn()
      .prepare('SELECT text FROM chat_messages WHERE userId = ? AND matchId = ? AND createdAt >= ? ORDER BY createdAt DESC LIMIT 10')
      .all(userId, matchId, since) as Array<{ text: string }>;
    return rows.map((r) => String(r.text));
  }
}
