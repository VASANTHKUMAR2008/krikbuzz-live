import http from 'node:http';
import WebSocket from 'ws';
import { seedDatabaseDefaults } from '../src/database';
import { SqliteRepository } from '../src/database/sqlite';
import { CricketSimulator } from '../src/simulator/engine';
import { RealtimeGateway } from '../src/websocket/gateway';
import { createEventBus } from '../src/websocket/pubsub';

const CLIENT_COUNT = 50;
const LIVE_BALLS = 5;

async function runLoadTest() {
  const db = new SqliteRepository(':memory:');
  await db.init();
  await seedDatabaseDefaults(db);
  const bus = await createEventBus();
  const server = http.createServer();
  const gateway = new RealtimeGateway(server, db, bus);
  const simulator = new CricketSimulator(db, gateway, { intervalMs: 10000 });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as { port: number };

  const clients: WebSocket[] = [];
  const received = new Array<number[]>(CLIENT_COUNT).fill(null).map(() => []);
  const latencies: number[] = [];
  const emitTimes = new Map<number, number>();

  try {
    // Seed 3 initial balls so clients test replay + live together
    for (let i = 0; i < 3; i++) {
      await simulator.tick('demo');
    }

    await Promise.all(
      Array.from({ length: CLIENT_COUNT }, (_, idx) =>
        new Promise<void>((resolve, reject) => {
          const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`);
          clients.push(ws);
          ws.on('message', (raw) => {
            const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
            if (msg.type === 'ball' && typeof msg.seq === 'number') {
              received[idx].push(msg.seq);
              const t0 = emitTimes.get(msg.seq);
              if (t0 !== undefined) {
                latencies.push(Date.now() - t0);
              }
            }
            if (msg.type === 'connected') resolve();
          });
          ws.on('error', reject);
        })
      )
    );

    // Emit LIVE_BALLS and measure broadcast delivery latency to all 50 concurrent clients
    for (let i = 0; i < LIVE_BALLS; i++) {
      const expectedSeq = 4 + i;
      emitTimes.set(expectedSeq, Date.now());
      await simulator.tick('demo');
      await new Promise((r) => setTimeout(r, 80));
    }

    // Small settle delay
    await new Promise((r) => setTimeout(r, 250));

    const expectedTotal = 3 + LIVE_BALLS;
    let passedClients = 0;
    let dupCount = 0;
    for (const seqs of received) {
      const unique = new Set(seqs);
      dupCount += seqs.length - unique.size;
      const inOrder = seqs.every((s, idx) => (idx === 0 ? true : s > seqs[idx - 1]));
      if (seqs.length === expectedTotal && inOrder) {
        passedClients += 1;
      }
    }

    latencies.sort((a, b) => a - b);
    const p50 = latencies[Math.floor(latencies.length * 0.5)] ?? 0;
    const p95 = latencies[Math.floor(latencies.length * 0.95)] ?? 0;
    const max = latencies[latencies.length - 1] ?? 0;

    console.log(
      JSON.stringify(
        {
          loadTest: '50-client-ws',
          clientsConnected: CLIENT_COUNT,
          clientsPassed: passedClients,
          expectedBallsPerClient: expectedTotal,
          duplicatesDetected: dupCount,
          liveSamples: latencies.length,
          latencyMs: { p50, p95, max },
        },
        null,
        2
      )
    );

    if (passedClients !== CLIENT_COUNT || dupCount !== 0 || max > 1000) {
      process.exitCode = 1;
    }
  } finally {
    for (const ws of clients) ws.close();
    await gateway.close();
    await bus.close();
    await db.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

void runLoadTest();
