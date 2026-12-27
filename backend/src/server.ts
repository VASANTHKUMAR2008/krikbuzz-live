import http from 'http';
import { createExpressApp } from './app';
import { env } from './config/env';
import { createDatabase, seedDatabaseDefaults } from './database';
import { CricketSimulator } from './simulator/engine';
import { RealtimeGateway } from './websocket/gateway';
import { createEventBus } from './websocket/pubsub';

async function bootstrap() {
  const db = await createDatabase();
  await seedDatabaseDefaults(db);

  const bus = await createEventBus();

  // Create HTTP server first so Socket.IO + native /ws share the exact same port
  const httpServer = http.createServer();
  const gateway = new RealtimeGateway(httpServer, db, bus);
  const simulator = new CricketSimulator(db, gateway);

  const app = createExpressApp({ db, bus, gateway, simulator });
  httpServer.on('request', app);

  await new Promise<void>((resolve) => {
    httpServer.listen(env.port, () => resolve());
  });

  console.log(`
  ╔══════════════════════════════════════════════════════════════╗
  ║  KRIKBUZZ LIVE BACKEND                                       ║
  ║  REST API   : http://localhost:${env.port}/api               ║
  ║  Native WS  : ws://localhost:${env.port}/ws?matchId=demo     ║
  ║  Socket.IO  : http://localhost:${env.port}/socket.io         ║
  ║  Database   : ${db.mode.padEnd(44)}║
  ║  Pub/Sub    : ${bus.mode.padEnd(44)}║
  ╚══════════════════════════════════════════════════════════════╝
  `);

  if (env.simulatorAutoStart) {
    await simulator.start('demo');
  }

  const shutdown = async () => {
    console.log('\n[server] Shutting down gracefully...');
    simulator.stopAll();
    await gateway.close();
    await bus.close();
    await db.close();
    httpServer.close(() => process.exit(0));
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

bootstrap().catch((err) => {
  console.error('[server] fatal startup error:', err);
  process.exit(1);
});
