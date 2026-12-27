import { Router } from 'express';
import { z } from 'zod';
import { moderateChatMessage } from '../ai/moderation';
import { DatabaseRepository } from '../database/repository';
import { createAuthMiddleware } from '../middleware/auth';
import { RealtimeGateway } from '../websocket/gateway';

const RATE_LIMIT_MAX_MESSAGES = 5;
const RATE_LIMIT_WINDOW_MS = 10_000;

const chatSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty.').max(280, 'Message cannot exceed 280 characters.'),
});

export function createChatRouter(
  db: DatabaseRepository,
  gateway: RealtimeGateway
): Router {
  const router = Router();
  const { authenticate } = createAuthMiddleware(db);

  // In-memory sliding window tracker complements DB count for burst safety
  const burstBuckets = new Map<string, number[]>();

  router.get('/:id/chat', async (req, res) => {
    try {
      const matchId = String(req.params.id);
      const match = await db.getMatchById(matchId);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }
      const limit = Math.min(100, Math.max(10, Number(req.query.limit || 50)));
      const messages = await db.getChatMessages(matchId, limit);
      res.status(200).json({
        matchId,
        messages,
        onlineCount: gateway.getOnlineCount(matchId),
      });
    } catch (err) {
      console.error('[chat/get] error:', err);
      res.status(500).json({ error: 'Failed to load chat messages.' });
    }
  });

  router.post('/:id/chat', authenticate, async (req, res) => {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid chat message.',
      });
      return;
    }

    const matchId = String(req.params.id);
    const userId = req.user!.id;
    const text = parsed.data.text;

    try {
      const match = await db.getMatchById(matchId);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }

      // 1. Server-side rate limiting: max 5 messages per user per 10 seconds
      const now = Date.now();
      const key = `${userId}:${matchId}`;
      const timestamps = (burstBuckets.get(key) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
      const dbCount = await db.countRecentUserMessages(userId, matchId, RATE_LIMIT_WINDOW_MS);

      if (timestamps.length >= RATE_LIMIT_MAX_MESSAGES || dbCount >= RATE_LIMIT_MAX_MESSAGES) {
        res.status(429).json({
          error: 'Rate limit exceeded: maximum 5 messages every 10 seconds.',
          retryAfterSeconds: 10,
        });
        return;
      }

      // 2. Duplicate spam prevention within 10s
      const recentTexts = await db.getRecentUserTexts(userId, matchId, RATE_LIMIT_WINDOW_MS);
      const duplicateCount = recentTexts.filter(
        (prev) => prev.trim().toLowerCase() === text.toLowerCase()
      ).length;
      if (duplicateCount >= 2) {
        res.status(422).json({
          error: 'Duplicate spam message blocked. Please share something new!',
          moderated: true,
        });
        return;
      }

      // 3. AI / local fallback moderation (must return HTTP 422 if blocked)
      const moderation = await moderateChatMessage(text);
      if (!moderation.allowed) {
        res.status(422).json({
          error: moderation.reason || 'Message blocked by Krikbuzz AI moderation.',
          moderated: true,
          source: moderation.source,
        });
        return;
      }

      // Record timestamp & persist
      timestamps.push(now);
      burstBuckets.set(key, timestamps);

      const message = await db.createChatMessage(userId, matchId, text);

      await gateway.broadcast(matchId, {
        type: 'chat',
        matchId,
        message,
      });

      res.status(201).json({ message });
    } catch (err) {
      console.error('[chat/post] error:', err);
      res.status(500).json({ error: 'Unable to send chat message right now.' });
    }
  });

  return router;
}
