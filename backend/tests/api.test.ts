import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createExpressApp } from '../src/app';
import { seedDatabaseDefaults } from '../src/database';
import { SqliteRepository } from '../src/database/sqlite';
import { CricketSimulator } from '../src/simulator/engine';
import { RealtimeGateway } from '../src/websocket/gateway';
import { createEventBus } from '../src/websocket/pubsub';
import { REFUSAL_MESSAGE } from '../src/ai/askMatch';

async function createTestServer() {
  const db = new SqliteRepository(':memory:');
  await db.init();
  await seedDatabaseDefaults(db);

  const bus = await createEventBus();
  const httpServer = http.createServer();
  const gateway = new RealtimeGateway(httpServer, db, bus);
  const simulator = new CricketSimulator(db, gateway, { intervalMs: 10000 });
  const app = createExpressApp({ db, bus, gateway, simulator });
  httpServer.on('request', app);

  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()));
  const addr = httpServer.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    db,
    simulator,
    async close() {
      simulator.stopAll();
      await gateway.close();
      await bus.close();
      await db.close();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    },
  };
}

async function req(baseUrl: string, path: string, options?: RequestInit) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('API contract: health, auth, roles, predictions, chat, moderation, rate-limit, ask AI', async () => {
  const srv = await createTestServer();
  try {
    // 1. Health check
    const health = await req(srv.baseUrl, '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'ok');

    // 2. Signup FAN (even if caller attempts role: ADMIN, backend MUST force FAN)
    const signup = await req(srv.baseUrl, '/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        email: 'fan1@example.com',
        password: 'password123',
        name: 'Cricket Fan One',
        role: 'ADMIN',
      }),
    });
    assert.equal(signup.status, 201);
    assert.ok(signup.data.token);
    assert.equal(signup.data.user.role, 'FAN');
    const fanToken = signup.data.token as string;

    // Duplicate email rejected
    const dupSignup = await req(srv.baseUrl, '/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email: 'fan1@example.com', password: 'password123', name: 'Dup' }),
    });
    assert.equal(dupSignup.status, 409);

    // Invalid login
    const badLogin = await req(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'fan1@example.com', password: 'wrongpassword' }),
    });
    assert.equal(badLogin.status, 401);

    // Valid login
    const login = await req(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'fan1@example.com', password: 'password123' }),
    });
    assert.equal(login.status, 200);
    assert.ok(login.data.token);

    // Admin login
    const adminLogin = await req(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: process.env.ADMIN_EMAIL || 'admin@krikbuzz.live', password: process.env.ADMIN_PASSWORD || 'Admin@12345' }),
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.data.user.role, 'ADMIN');
    const adminToken = adminLogin.data.token as string;

    // 3. RBAC: FAN cannot call /simulate, ADMIN can
    const fanSim = await req(srv.baseUrl, '/api/matches/demo/simulate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ action: 'step' }),
    });
    assert.equal(fanSim.status, 403);

    const noAuthSim = await req(srv.baseUrl, '/api/matches/demo/simulate', {
      method: 'POST',
      body: JSON.stringify({ action: 'step' }),
    });
    assert.equal(noAuthSim.status, 401);

    // 4. Predictions before over 1 starts -> allowed
    const pred1 = await req(srv.baseUrl, '/api/matches/demo/predictions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }),
    });
    assert.equal(pred1.status, 201);

    // Duplicate prediction for same user/match/innings/over -> 409
    const predDup = await req(srv.baseUrl, '/api/matches/demo/predictions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '0-5' }),
    });
    assert.equal(predDup.status, 409);

    // 5. Admin steps first ball -> over 1 is now LOCKED
    const step1 = await req(srv.baseUrl, '/api/matches/demo/simulate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ action: 'step' }),
    });
    assert.equal(step1.status, 200);
    assert.equal(step1.data.ball.seq, 1);

    // Second fan tries to predict over 1 AFTER ball 1 -> 409 locked!
    const fan2 = await req(srv.baseUrl, '/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email: 'fan2@example.com', password: 'password123', name: 'Fan Two' }),
    });
    const fan2Token = fan2.data.token as string;
    const lockedPred = await req(srv.baseUrl, '/api/matches/demo/predictions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan2Token}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '11+' }),
    });
    assert.equal(lockedPred.status, 409);

    // Advance until over 1 finishes (up to 15 ticks to account for wides/no-balls)
    for (let i = 0; i < 15; i++) {
      const snap = await srv.simulator.getSnapshot('demo');
      if (snap && snap.current.legalBalls >= 6) break;
      await srv.simulator.tick('demo');
    }

    // Leaderboard must now have fan1 scored with 0, 3, or 10 points
    const lb = await req(srv.baseUrl, '/api/matches/demo/leaderboard');
    assert.equal(lb.status, 200);
    assert.equal(lb.data.leaderboard.length, 1);
    assert.ok([0, 3, 10].includes(lb.data.leaderboard[0].totalPoints));

    // 6. Balls endpoint with `since`
    const ballsSince1 = await req(srv.baseUrl, '/api/matches/demo/balls?since=1');
    assert.equal(ballsSince1.status, 200);
    assert.ok(ballsSince1.data.balls.length >= 5);
    assert.equal(ballsSince1.data.balls[0].seq, 2);

    // 7. Ask the Match grounded answers + unknown refusal
    const askScorer = await req(srv.baseUrl, '/api/matches/demo/ask', {
      method: 'POST',
      body: JSON.stringify({ question: 'Who is the top scorer?' }),
    });
    assert.equal(askScorer.status, 200);
    assert.equal(askScorer.data.grounded, true);
    assert.equal(askScorer.data.refusal, false);

    const askWickets = await req(srv.baseUrl, '/api/matches/demo/ask', {
      method: 'POST',
      body: JSON.stringify({ question: 'How many wickets have fallen?' }),
    });
    assert.equal(askWickets.status, 200);
    assert.equal(askWickets.data.grounded, true);

    const askUnknown = await req(srv.baseUrl, '/api/matches/demo/ask', {
      method: 'POST',
      body: JSON.stringify({ question: 'What is the weather forecast tomorrow and who will win?' }),
    });
    assert.equal(askUnknown.status, 200);
    assert.equal(askUnknown.data.refusal, true);
    assert.equal(askUnknown.data.answer, REFUSAL_MESSAGE);

    // 8. Chat moderation (422) & rate limit (429 after 5 msgs/10s)
    const abuseChat = await req(srv.baseUrl, '/api/matches/demo/chat', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ text: 'You are a fucking idiot' }),
    });
    assert.equal(abuseChat.status, 422);

    for (let i = 1; i <= 5; i++) {
      const okMsg = await req(srv.baseUrl, '/api/matches/demo/chat', {
        method: 'POST',
        headers: { Authorization: `Bearer ${fanToken}` },
        body: JSON.stringify({ text: `Awesome ball number ${i}!` }),
      });
      assert.equal(okMsg.status, 201);
    }

    const rateLimited = await req(srv.baseUrl, '/api/matches/demo/chat', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ text: 'One more message too fast!' }),
    });
    assert.equal(rateLimited.status, 429);

    // 9. GET /api/matches
    const matchesRes = await req(srv.baseUrl, '/api/matches');
    assert.equal(matchesRes.status, 200);
    assert.ok(matchesRes.data.matches.some((m: { id: string }) => m.id === 'demo'));
  } finally {
    await srv.close();
  }
});
