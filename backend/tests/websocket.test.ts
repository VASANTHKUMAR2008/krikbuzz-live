import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import WebSocket from 'ws';
import { seedDatabaseDefaults } from '../src/database';
import { SqliteRepository } from '../src/database/sqlite';
import { CricketSimulator } from '../src/simulator/engine';
import { RealtimeGateway } from '../src/websocket/gateway';
import { createEventBus } from '../src/websocket/pubsub';

test('WebSocket reconnect replay sends missed balls in ascending order with zero duplicates', async () => {
  const db = new SqliteRepository(':memory:');
  await db.init();
  await seedDatabaseDefaults(db);
  const bus = await createEventBus();
  const server = http.createServer();
  const gateway = new RealtimeGateway(server, db, bus);
  const simulator = new CricketSimulator(db, gateway, { intervalMs: 10000 });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as { port: number };

  try {
    // Emit 8 balls before the reconnecting client joins
    for (let i = 0; i < 8; i++) {
      await simulator.tick('demo');
    }

    // Reconnect from since=3 -> must receive 4,5,6,7,8 in exact order, then live 9,10,11
    const receivedSeqs: number[] = [];
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=3`);

    await new Promise<void>((resolve, reject) => {
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
        if (msg.type === 'ball' && typeof msg.seq === 'number') {
          receivedSeqs.push(msg.seq);
          if (receivedSeqs.length === 8) {
            resolve();
          }
        }
        if (msg.type === 'connected') {
          // Immediately fire 3 more live deliveries once replay finishes
          void (async () => {
            await simulator.tick('demo');
            await simulator.tick('demo');
            await simulator.tick('demo');
          })();
        }
      });
      ws.on('error', reject);
      setTimeout(() => reject(new Error(`Timed out waiting for balls. Received: ${receivedSeqs.join(',')}`)), 5000);
    });

    assert.deepEqual(receivedSeqs, [4, 5, 6, 7, 8, 9, 10, 11]);
    ws.close();
  } finally {
    await gateway.close();
    await bus.close();
    await db.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
