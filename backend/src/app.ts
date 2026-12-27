import cors from 'cors';
import express, { Express, NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { isGeminiConfigured } from './ai/geminiClient';
import { createAuthRouter } from './auth/router';
import { createChatRouter } from './chat/router';
import { env } from './config/env';
import { DatabaseRepository } from './database/repository';
import { createMatchesRouter } from './matches/router';
import { createPredictionsRouter } from './predictions/router';
import { CricketSimulator } from './simulator/engine';
import { RealtimeGateway } from './websocket/gateway';
import { EventBus } from './websocket/pubsub';

export interface AppDependencies {
  db: DatabaseRepository;
  bus: EventBus;
  gateway: RealtimeGateway;
  simulator: CricketSimulator;
}

export function createExpressApp({ db, bus, gateway, simulator }: AppDependencies): Express {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin: true,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    })
  );
  app.use(express.json({ limit: '512kb' }));

  // Mandatory health endpoint
  app.get('/api/health', async (_req, res) => {
    const dbOk = await db.ping();
    res.status(dbOk ? 200 : 503).json({
      status: dbOk ? 'ok' : 'degraded',
      instanceId: env.instanceId,
      database: db.mode,
      pubsub: bus.mode,
      ai: isGeminiConfigured() ? 'gemini' : 'deterministic-fallback',
      demoSimulatorRunning: simulator.isRunning('demo'),
      onlineDemoFans: gateway.getOnlineCount('demo'),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/matches', createMatchesRouter(db, simulator, gateway));
  app.use('/api/matches', createPredictionsRouter(db, simulator, gateway));
  app.use('/api/matches', createChatRouter(db, gateway));

  // 404 handler
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Global error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[express] unhandled error:', err);
    if (res.headersSent) return;
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}
