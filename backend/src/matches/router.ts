import { Router } from 'express';
import { z } from 'zod';
import { answerMatchQuestion, buildInningsHighlights } from '../ai/askMatch';
import { DatabaseRepository } from '../database/repository';
import { createAuthMiddleware } from '../middleware/auth';
import { CricketSimulator } from '../simulator/engine';
import { RealtimeGateway } from '../websocket/gateway';

const askSchema = z.object({
  question: z.string().trim().min(2, 'Please ask a question.').max(300),
});

const simulateSchema = z.object({
  action: z.enum(['start', 'stop', 'step', 'reset', 'new_innings']).optional().default('step'),
});

const streamSchema = z.object({
  streamUrl: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .refine(
      (val) => {
        if (!val) return true;
        try {
          const parsed = new URL(val);
          return parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
          return false;
        }
      },
      { message: 'Stream URL must be a valid http:// or https:// URL.' }
    ),
});

export function createMatchesRouter(
  db: DatabaseRepository,
  simulator: CricketSimulator,
  gateway?: RealtimeGateway
): Router {
  const router = Router();
  const { authenticate, requireRole } = createAuthMiddleware(db);

  router.get('/', async (_req, res) => {
    try {
      const matches = await db.listMatches();
      const enriched = await Promise.all(
        matches.map(async (m) => {
          const snap = await simulator.getSnapshot(m.id);
          return {
            ...m,
            simulatorRunning: simulator.isRunning(m.id),
            summary: snap
              ? {
                  latestSeq: snap.latestSeq,
                  battingShort: snap.current.battingShort,
                  bowlingShort: snap.current.bowlingShort,
                  runs: snap.current.runs,
                  wickets: snap.current.wickets,
                  oversDisplay: snap.current.oversDisplay,
                  runRate: snap.current.runRate,
                  target: snap.target,
                  innings1Score: `${snap.innings1.runs}/${snap.innings1.wickets}`,
                  innings1Overs: snap.innings1.oversDisplay,
                  innings2Score: snap.innings2 ? `${snap.innings2.runs}/${snap.innings2.wickets}` : null,
                  innings2Overs: snap.innings2 ? snap.innings2.oversDisplay : null,
                }
              : null,
          };
        })
      );
      res.status(200).json({ matches: enriched });
    } catch (err) {
      console.error('[matches/list] error:', err);
      res.status(500).json({ error: 'Failed to load matches.' });
    }
  });

  router.get('/:id', async (req, res) => {
    try {
      const snapshot = await simulator.getSnapshot(req.params.id);
      if (!snapshot) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }
      res.status(200).json(snapshot);
    } catch (err) {
      console.error('[matches/detail] error:', err);
      res.status(500).json({ error: 'Failed to load match details.' });
    }
  });

  router.get('/:id/balls', async (req, res) => {
    try {
      const matchId = req.params.id;
      const match = await db.getMatchById(matchId);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }

      const sinceRaw = req.query.since;
      const limitRaw = req.query.limit;
      const since = sinceRaw !== undefined ? Math.max(0, Number.parseInt(String(sinceRaw), 10) || 0) : 0;
      const limit = limitRaw !== undefined ? Math.min(500, Math.max(1, Number.parseInt(String(limitRaw), 10) || 100)) : undefined;

      const balls = await db.getBallsSince(matchId, since, limit);
      res.status(200).json({ balls });
    } catch (err) {
      console.error('[matches/balls] error:', err);
      res.status(500).json({ error: 'Failed to load balls.' });
    }
  });

  router.post('/:id/ask', async (req, res) => {
    const parsed = askSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid question.' });
      return;
    }

    try {
      const snapshot = await simulator.getSnapshot(req.params.id);
      if (!snapshot) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }

      const result = await answerMatchQuestion(parsed.data.question, snapshot);
      res.status(200).json(result);
    } catch (err) {
      console.error('[matches/ask] error:', err);
      res.status(500).json({ error: 'Unable to answer right now.' });
    }
  });

  router.get('/:id/summary', async (req, res) => {
    try {
      const snapshot = await simulator.getSnapshot(req.params.id);
      if (!snapshot) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }
      res.status(200).json(buildInningsHighlights(snapshot));
    } catch (err) {
      console.error('[matches/summary] error:', err);
      res.status(500).json({ error: 'Unable to generate summary.' });
    }
  });

  // Admin-only stream URL configuration (broadcasts live to all viewers)
  router.post('/:id/stream', authenticate, requireRole('ADMIN'), async (req, res) => {
    const matchId = String(req.params.id);
    const parsed = streamSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid stream URL.' });
      return;
    }

    try {
      const match = await db.getMatchById(matchId);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }

      const streamUrl = parsed.data.streamUrl ? parsed.data.streamUrl.trim() : null;
      await db.updateMatch(matchId, { streamUrl });
      const snapshot = await simulator.getSnapshot(matchId);

      if (gateway) {
        await gateway.broadcast(matchId, {
          type: 'stream_updated',
          matchId,
          streamUrl,
        });
      }

      res.status(200).json({ matchId, streamUrl, snapshot });
    } catch (err) {
      console.error('[matches/stream] error:', err);
      res.status(500).json({ error: 'Unable to update stream URL.' });
    }
  });

  // Admin-only simulation control endpoint
  router.post('/:id/simulate', authenticate, requireRole('ADMIN'), async (req, res) => {
    const matchId = String(req.params.id);
    const parsed = simulateSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid simulation action.' });
      return;
    }

    try {
      const match = await db.getMatchById(matchId);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }

      const { action } = parsed.data;
      if (action === 'start') {
        await simulator.start(matchId);
        res.status(200).json({ status: 'started', matchId, running: true });
        return;
      }
      if (action === 'stop') {
        simulator.stop(matchId);
        res.status(200).json({ status: 'stopped', matchId, running: false });
        return;
      }
      if (action === 'reset') {
        const snapshot = await simulator.reset(matchId);
        res.status(200).json({ status: 'reset', matchId, running: simulator.isRunning(matchId), snapshot });
        return;
      }
      if (action === 'new_innings') {
        const snapshot = await simulator.startNewInnings(matchId);
        res.status(200).json({ status: 'innings_changed', matchId, snapshot });
        return;
      }

      // Default: step one ball immediately
      const ball = await simulator.tick(matchId);
      const snapshot = await simulator.getSnapshot(matchId);
      res.status(200).json({ status: 'stepped', matchId, ball, snapshot });
    } catch (err) {
      console.error('[matches/simulate] error:', err);
      res.status(500).json({ error: 'Simulation control failed.' });
    }
  });

  return router;
}
