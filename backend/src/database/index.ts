import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { DatabaseRepository } from './repository';
import { PrismaRepository } from './prisma';
import { SqliteRepository } from './sqlite';

export async function createDatabase(): Promise<DatabaseRepository> {
  if (env.dbMode === 'sqlite') {
    const repo = new SqliteRepository(env.sqlitePath);
    await repo.init();
    console.log(`[db] Using local SQLite database at ${env.sqlitePath}`);
    return repo;
  }

  if (env.databaseUrl && (env.dbMode === 'prisma' || env.dbMode === 'auto')) {
    try {
      const repo = new PrismaRepository(env.databaseUrl);
      await repo.init();
      console.log('[db] Connected to PostgreSQL via Prisma ORM');
      return repo;
    } catch (err) {
      if (env.dbMode === 'prisma') {
        throw err;
      }
      console.warn(
        `[db] PostgreSQL unavailable (${err instanceof Error ? err.message : String(err)}). Falling back to persistent local SQLite at ${env.sqlitePath}.`
      );
    }
  }

  const repo = new SqliteRepository(env.sqlitePath);
  await repo.init();
  console.log(`[db] Using persistent local SQLite database at ${env.sqlitePath}`);
  return repo;
}

export async function seedDatabaseDefaults(db: DatabaseRepository): Promise<void> {
  const existingAdmin = await db.findUserByEmail(env.adminEmail);
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(env.adminPassword, 10);
    await db.createUser({
      name: env.adminName,
      email: env.adminEmail,
      passwordHash,
      role: 'ADMIN',
    });
    console.log(`[seed] Created admin account: ${env.adminEmail}`);
  }

  const demoFan = await db.findUserByEmail('arjun@krikbuzz.live');
  if (!demoFan) {
    const passwordHash = await bcrypt.hash('Fan@12345', 10);
    await db.createUser({
      name: 'Arjun Mehta',
      email: 'arjun@krikbuzz.live',
      passwordHash,
      role: 'FAN',
    });
  }

  await db.upsertMatch({
    id: 'demo',
    name: 'India vs Australia — 1st T20I',
    series: 'Krikbuzz Champions T20 Series',
    venue: 'Wankhede Stadium, Mumbai',
    format: 'T20',
    teamA: 'INDIA',
    teamAShort: 'IND',
    teamB: 'AUSTRALIA',
    teamBShort: 'AUS',
    oversLimit: env.simulatorOversPerInnings,
    status: 'LIVE',
    currentInnings: 1,
    battingFirst: 'A',
    startTime: new Date().toISOString(),
  });

  await db.upsertMatch({
    id: 'eng-sa-2026',
    name: 'England vs South Africa — 2nd T20I',
    series: 'Krikbuzz Global T20 Tour',
    venue: "Lord's, London",
    format: 'T20',
    teamA: 'ENGLAND',
    teamAShort: 'ENG',
    teamB: 'SOUTH AFRICA',
    teamBShort: 'RSA',
    oversLimit: 20,
    status: 'UPCOMING',
    currentInnings: 1,
    battingFirst: 'A',
    startTime: new Date(Date.now() + 3600 * 1000 * 5).toISOString(),
  });

  await db.upsertMatch({
    id: 'nz-pak-2026',
    name: 'New Zealand vs Pakistan — 3rd T20I',
    series: 'Pacific Tri-Nation Cup',
    venue: 'Eden Park, Auckland',
    format: 'T20',
    teamA: 'NEW ZEALAND',
    teamAShort: 'NZ',
    teamB: 'PAKISTAN',
    teamBShort: 'PAK',
    oversLimit: 20,
    status: 'UPCOMING',
    currentInnings: 1,
    battingFirst: 'A',
    startTime: new Date(Date.now() + 3600 * 1000 * 24).toISOString(),
  });

  await db.upsertMatch({
    id: 'ind-eng-final',
    name: 'India vs England — Final',
    series: 'Champions Trophy 2026',
    venue: 'Narendra Modi Stadium, Ahmedabad',
    format: 'T20',
    teamA: 'INDIA',
    teamAShort: 'IND',
    teamB: 'ENGLAND',
    teamBShort: 'ENG',
    oversLimit: 20,
    status: 'COMPLETED',
    currentInnings: 2,
    battingFirst: 'A',
    targetScore: 185,
    resultSummary: 'INDIA won by 14 runs',
    startTime: new Date(Date.now() - 3600 * 1000 * 18).toISOString(),
  });

  // Seed a compact finished scorecard for the completed match if empty so Completed tab feels alive
  const completedBalls = await db.getAllMatchBalls('ind-eng-final');
  if (completedBalls.length === 0) {
    const sampleSeq = [
      { seq: 1, innings: 1, over: 1, ball: 1, isLegal: true, batter: 'Rohit Sharma', nonStriker: 'Virat Kohli', bowler: 'Jofra Archer', runs: 4, extras: 0, extraType: null, totalRuns: 4, wicket: false, wicketType: null, dismissed: null, commentary: 'Cracked through extra cover for a crisp boundary!' },
      { seq: 2, innings: 1, over: 1, ball: 2, isLegal: true, batter: 'Rohit Sharma', nonStriker: 'Virat Kohli', bowler: 'Jofra Archer', runs: 6, extras: 0, extraType: null, totalRuns: 6, wicket: false, wicketType: null, dismissed: null, commentary: 'Pulled high into the deep square leg stands for six!' },
      { seq: 3, innings: 1, over: 1, ball: 3, isLegal: true, batter: 'Rohit Sharma', nonStriker: 'Virat Kohli', bowler: 'Jofra Archer', runs: 1, extras: 0, extraType: null, totalRuns: 1, wicket: false, wicketType: null, dismissed: null, commentary: 'Tapped into mid-on for a quick single.' },
      { seq: 4, innings: 1, over: 1, ball: 4, isLegal: true, batter: 'Virat Kohli', nonStriker: 'Rohit Sharma', bowler: 'Jofra Archer', runs: 0, extras: 0, extraType: null, totalRuns: 0, wicket: false, wicketType: null, dismissed: null, commentary: 'Firmly defended back to the bowler.' },
      { seq: 5, innings: 1, over: 1, ball: 5, isLegal: true, batter: 'Virat Kohli', nonStriker: 'Rohit Sharma', bowler: 'Jofra Archer', runs: 2, extras: 0, extraType: null, totalRuns: 2, wicket: false, wicketType: null, dismissed: null, commentary: 'Placed nicely through mid-wicket for a brace.' },
      { seq: 6, innings: 1, over: 1, ball: 6, isLegal: true, batter: 'Virat Kohli', nonStriker: 'Rohit Sharma', bowler: 'Jofra Archer', runs: 4, extras: 0, extraType: null, totalRuns: 4, wicket: false, wicketType: null, dismissed: null, commentary: 'Classic cover drive racing across the outfield for four!' },
    ];
    for (const b of sampleSeq) {
      await db.insertBall({ matchId: 'ind-eng-final', ...b });
    }
  }
}
