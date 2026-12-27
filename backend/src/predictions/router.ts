import { Router } from 'express';
import { z } from 'zod';
import { DatabaseRepository, UniqueConstraintError } from '../database/repository';
import { createAuthMiddleware } from '../middleware/auth';
import { CricketSimulator } from '../simulator/engine';
import { PredictionBucket } from '../types/domain';
import { RealtimeGateway } from '../websocket/gateway';

const predictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(50),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

function buildDistribution(predictions: Array<{ bucket: PredictionBucket }>) {
  const counts: Record<PredictionBucket, number> = {
    '0-5': 0,
    '6-10': 0,
    '11+': 0,
  };
  for (const p of predictions) {
    if (p.bucket in counts) counts[p.bucket] += 1;
  }
  const total = predictions.length;
  return {
    total,
    counts,
    percentages: {
      '0-5': total > 0 ? Math.round((counts['0-5'] / total) * 100) : 0,
      '6-10': total > 0 ? Math.round((counts['6-10'] / total) * 100) : 0,
      '11+': total > 0 ? Math.round((counts['11+'] / total) * 100) : 0,
    },
  };
}

export function createPredictionsRouter(
  db: DatabaseRepository,
  simulator: CricketSimulator,
  gateway: RealtimeGateway
): Router {
  const router = Router();
  const { authenticate, optionalAuth } = createAuthMiddleware(db);

  // GET /api/matches/:id/predictions
  router.get('/:id/predictions', optionalAuth, async (req, res) => {
    try {
      const matchId = String(req.params.id);
      const snapshot = await simulator.getSnapshot(matchId);
      if (!snapshot) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }

      const cur = snapshot.current;
      // The target predictable over is:
      // - currentOver if no ball of currentOver has been bowled yet
      // - currentOver + 1 once currentOver has begun
      const openInnings = snapshot.match.currentInnings;
      const openOver = cur.activeOverStarted ? cur.currentOver + 1 : cur.currentOver;
      const withinLimit = openOver <= snapshot.match.oversLimit && snapshot.match.status !== 'COMPLETED';

      const overPreds = await db.getOverPredictions(matchId, openInnings, openOver);
      const activeDistribution = buildDistribution(overPreds);

      // Also include active over in-progress distribution if different
      const inProgressDistribution = cur.activeOverStarted
        ? buildDistribution(await db.getOverPredictions(matchId, openInnings, cur.currentOver))
        : null;

      const userPredictions = req.user
        ? await db.getUserPredictions(matchId, req.user.id)
        : [];

      const scoredUserPreds = userPredictions.filter((p) => p.scored);
      const exactUserPreds = scoredUserPreds.filter((p) => p.points === 10).length;
      const totalUserPoints = scoredUserPreds.reduce((sum, p) => sum + (p.points ?? 0), 0);

      res.status(200).json({
        matchId,
        openInnings,
        openOver,
        isOpen: withinLimit,
        activeOverStarted: cur.activeOverStarted,
        currentOver: cur.currentOver,
        distribution: activeDistribution,
        inProgressDistribution,
        userPredictions,
        userStats: {
          totalPoints: totalUserPoints,
          scoredCount: scoredUserPreds.length,
          correctCount: exactUserPreds,
          accuracy: scoredUserPreds.length > 0 ? Math.round((exactUserPreds / scoredUserPreds.length) * 1000) / 10 : 0,
        },
      });
    } catch (err) {
      console.error('[predictions/get] error:', err);
      res.status(500).json({ error: 'Failed to load predictions.' });
    }
  });

  // POST /api/matches/:id/predictions
  router.post('/:id/predictions', authenticate, async (req, res) => {
    const parsed = predictionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid prediction payload.',
      });
      return;
    }

    try {
      const matchId = String(req.params.id);
      const snapshot = await simulator.getSnapshot(matchId);
      if (!snapshot) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }

      if (snapshot.match.status === 'COMPLETED') {
        res.status(409).json({ error: 'Match has ended. Predictions are closed.' });
        return;
      }

      const { innings, over, bucket } = parsed.data;
      if (over > snapshot.match.oversLimit) {
        res.status(400).json({ error: `Over must be between 1 and ${snapshot.match.oversLimit}.` });
        return;
      }

      const cur = snapshot.current;
      const isPastInnings = innings < snapshot.match.currentInnings;
      const isSameInningsLocked =
        innings === snapshot.match.currentInnings &&
        (over < cur.currentOver || (over === cur.currentOver && cur.activeOverStarted));

      if (isPastInnings || isSameInningsLocked) {
        res.status(409).json({
          error: `Predictions for innings ${innings}, over ${over} are locked because that over has already started.`,
        });
        return;
      }

      const prediction = await db.createPrediction({
        userId: req.user!.id,
        matchId,
        innings,
        over,
        bucket,
      });

      const overPreds = await db.getOverPredictions(matchId, innings, over);
      const distribution = buildDistribution(overPreds);

      await gateway.broadcast(matchId, {
        type: 'prediction_update',
        matchId,
        innings,
        over,
        distribution,
      });

      res.status(201).json({
        prediction,
        distribution,
      });
    } catch (err) {
      if (err instanceof UniqueConstraintError) {
        res.status(409).json({ error: err.message });
        return;
      }
      console.error('[predictions/create] error:', err);
      res.status(500).json({ error: 'Failed to submit prediction.' });
    }
  });

  // GET /api/matches/:id/leaderboard
  router.get('/:id/leaderboard', async (req, res) => {
    try {
      const matchId = String(req.params.id);
      const match = await db.getMatchById(matchId);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }
      const leaderboard = await db.getLeaderboard(matchId);
      res.status(200).json({ matchId, leaderboard });
    } catch (err) {
      console.error('[leaderboard/get] error:', err);
      res.status(500).json({ error: 'Failed to load leaderboard.' });
    }
  });

  return router;
}
