import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') });

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  instanceId: process.env.INSTANCE_ID || `api-${process.pid}`,

  databaseUrl: (process.env.DATABASE_URL || '').trim(),
  dbMode: (process.env.DB_MODE || 'auto').toLowerCase() as 'auto' | 'prisma' | 'sqlite',
  sqlitePath: process.env.SQLITE_PATH || path.resolve(process.cwd(), 'data', 'krikbuzz.db'),

  redisUrl: (process.env.REDIS_URL || '').trim(),

  jwtSecret: process.env.JWT_SECRET || 'krikbuzz-dev-secret-change-in-production-2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',

  adminEmail: (process.env.ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@12345',
  adminName: process.env.ADMIN_NAME || 'Krikbuzz Admin',

  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',

  simulatorIntervalMs: Math.max(500, Number(process.env.SIMULATOR_INTERVAL_MS || 2800)),
  simulatorOversPerInnings: Math.max(2, Number(process.env.SIMULATOR_OVERS_PER_INNINGS || 20)),
  simulatorAutoStart: process.env.SIMULATOR_AUTO_START !== 'false',
};
