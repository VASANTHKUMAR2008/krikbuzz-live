import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { DatabaseRepository, UniqueConstraintError } from '../database/repository';
import { signAuthToken, toPublicUser } from './jwt';
import { createAuthMiddleware } from '../middleware/auth';

const signupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Please provide a valid email address').max(120),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export function createAuthRouter(db: DatabaseRepository): Router {
  const router = Router();
  const { authenticate } = createAuthMiddleware(db);

  router.post('/signup', async (req, res) => {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid signup input',
        details: parsed.error.flatten(),
      });
      return;
    }

    try {
      const passwordHash = await bcrypt.hash(parsed.data.password, 10);
      // Always assign FAN role on public signup — never trust frontend role field
      const user = await db.createUser({
        name: parsed.data.name,
        email: parsed.data.email.toLowerCase(),
        passwordHash,
        role: 'FAN',
      });
      const token = signAuthToken(user);
      res.status(201).json({
        token,
        user: toPublicUser(user),
      });
    } catch (err) {
      if (err instanceof UniqueConstraintError) {
        res.status(409).json({ error: err.message });
        return;
      }
      console.error('[auth/signup] error:', err);
      res.status(500).json({ error: 'Unable to create account right now.' });
    }
  });

  router.post('/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid login credentials',
      });
      return;
    }

    try {
      const user = await db.findUserByEmail(parsed.data.email.toLowerCase());
      if (!user) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
      if (!valid) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      const token = signAuthToken(user);
      res.status(200).json({
        token,
        user: toPublicUser(user),
      });
    } catch (err) {
      console.error('[auth/login] error:', err);
      res.status(500).json({ error: 'Unable to log in right now.' });
    }
  });

  router.get('/me', authenticate, async (req, res) => {
    res.status(200).json({ user: req.user });
  });

  router.post('/logout', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  return router;
}
