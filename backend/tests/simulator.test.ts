import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { seedDatabaseDefaults } from '../src/database';
import { SqliteRepository } from '../src/database/sqlite';
import { CricketSimulator } from '../src/simulator/engine';
import { bucketForRuns, calculatePredictionPoints, computeInningsSummary, formatOvers } from '../src/utils/cricket';
import { RealtimeGateway } from '../src/websocket/gateway';
import { createEventBus } from '../src/websocket/pubsub';

test('Cricket rules: legal ball counting, wides/no-balls, overs, wickets, extras, prediction scoring', async () => {
  assert.equal(formatOvers(0), '0.0');
  assert.equal(formatOvers(5), '0.5');
  assert.equal(formatOvers(6), '1.0');
  assert.equal(formatOvers(106), '17.4');

  assert.equal(bucketForRuns(0), '0-5');
  assert.equal(bucketForRuns(5), '0-5');
  assert.equal(bucketForRuns(6), '6-10');
  assert.equal(bucketForRuns(10), '6-10');
  assert.equal(bucketForRuns(11), '11+');

  assert.equal(calculatePredictionPoints('6-10', '6-10'), 10);
  assert.equal(calculatePredictionPoints('0-5', '6-10'), 3);
  assert.equal(calculatePredictionPoints('11+', '6-10'), 3);
  assert.equal(calculatePredictionPoints('0-5', '11+'), 0);

  const db = new SqliteRepository(':memory:');
  await db.init();
  await seedDatabaseDefaults(db);
  const match = (await db.getMatchById('demo'))!;

  // Deterministic sequence including wide, no-ball, 4, 6, wicket, leg-bye
  const balls = [
    await db.insertBall({ matchId: 'demo', seq: 1, innings: 1, over: 1, ball: 0, isLegal: false, batter: 'Rohit Sharma', nonStriker: 'Virat Kohli', bowler: 'Mitchell Starc', runs: 0, extras: 1, extraType: 'WIDE', totalRuns: 1, wicket: false, wicketType: null, dismissed: null, commentary: '' }),
    await db.insertBall({ matchId: 'demo', seq: 2, innings: 1, over: 1, ball: 1, isLegal: true, batter: 'Rohit Sharma', nonStriker: 'Virat Kohli', bowler: 'Mitchell Starc', runs: 4, extras: 0, extraType: null, totalRuns: 4, wicket: false, wicketType: null, dismissed: null, commentary: '' }),
    await db.insertBall({ matchId: 'demo', seq: 3, innings: 1, over: 1, ball: 1, isLegal: false, batter: 'Rohit Sharma', nonStriker: 'Virat Kohli', bowler: 'Mitchell Starc', runs: 6, extras: 1, extraType: 'NO_BALL', totalRuns: 7, wicket: false, wicketType: null, dismissed: null, commentary: '' }),
    await db.insertBall({ matchId: 'demo', seq: 4, innings: 1, over: 1, ball: 2, isLegal: true, batter: 'Rohit Sharma', nonStriker: 'Virat Kohli', bowler: 'Mitchell Starc', runs: 0, extras: 2, extraType: 'LEG_BYE', totalRuns: 2, wicket: false, wicketType: null, dismissed: null, commentary: '' }),
    await db.insertBall({ matchId: 'demo', seq: 5, innings: 1, over: 1, ball: 3, isLegal: true, batter: 'Rohit Sharma', nonStriker: 'Virat Kohli', bowler: 'Mitchell Starc', runs: 0, extras: 0, extraType: null, totalRuns: 0, wicket: true, wicketType: 'Caught', dismissed: 'Rohit Sharma', commentary: '' }),
    await db.insertBall({ matchId: 'demo', seq: 6, innings: 1, over: 1, ball: 4, isLegal: true, batter: 'Suryakumar Yadav', nonStriker: 'Virat Kohli', bowler: 'Mitchell Starc', runs: 1, extras: 0, extraType: null, totalRuns: 1, wicket: false, wicketType: null, dismissed: null, commentary: '' }),
    await db.insertBall({ matchId: 'demo', seq: 7, innings: 1, over: 1, ball: 5, isLegal: true, batter: 'Virat Kohli', nonStriker: 'Suryakumar Yadav', bowler: 'Mitchell Starc', runs: 0, extras: 0, extraType: null, totalRuns: 0, wicket: false, wicketType: null, dismissed: null, commentary: '' }),
    await db.insertBall({ matchId: 'demo', seq: 8, innings: 1, over: 1, ball: 6, isLegal: true, batter: 'Virat Kohli', nonStriker: 'Suryakumar Yadav', bowler: 'Mitchell Starc', runs: 2, extras: 0, extraType: null, totalRuns: 2, wicket: false, wicketType: null, dismissed: null, commentary: '' }),
  ];

  const summary = computeInningsSummary(match, 1, balls);
  assert.equal(summary.runs, 17);
  assert.equal(summary.wickets, 1);
  assert.equal(summary.legalBalls, 6);
  assert.equal(summary.oversDisplay, '1.0');
  assert.equal(summary.extras.total, 4);
  assert.equal(summary.extras.wides, 1);
  assert.equal(summary.extras.noBalls, 1);
  assert.equal(summary.extras.legByes, 2);

  // Bowler runs exclude leg-byes (17 - 2 = 15)
  assert.equal(summary.bowlers[0].runs, 15);
  assert.equal(summary.bowlers[0].wickets, 1);

  await db.close();
});

test('Simulator generates strictly increasing seq numbers and accurate snapshots', async () => {
  const db = new SqliteRepository(':memory:');
  await db.init();
  await seedDatabaseDefaults(db);
  const bus = await createEventBus();
  const server = http.createServer();
  const gateway = new RealtimeGateway(server, db, bus);
  const simulator = new CricketSimulator(db, gateway, { intervalMs: 10000 });

  const seqs: number[] = [];
  for (let i = 0; i < 15; i++) {
    const ball = await simulator.tick('demo');
    assert.ok(ball);
    seqs.push(ball.seq);
  }

  for (let i = 1; i < seqs.length; i++) {
    assert.equal(seqs[i], seqs[i - 1] + 1);
  }

  const snap = await simulator.getSnapshot('demo');
  assert.ok(snap);
  assert.equal(snap.latestSeq, 15);
  assert.ok(snap.current.legalBalls >= 1);

  await gateway.close();
  await bus.close();
  await db.close();
});
