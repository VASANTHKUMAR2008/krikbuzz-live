import { NextFunction, Request, Response } from 'express';
import { verifyAuthToken } from '../auth/jwt';
import { DatabaseRepository } from '../database/repository';
import { PublicUser, Role } from '../types/domain';
import { toPublicUser } from '../auth/jwt';

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
    }
  }
}

export function createAuthMiddleware(db: DatabaseRepository) {
  const extractToken = (req: Request): string | null => {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      return header.slice(7).trim();
    }
    return null;
  };

  const authenticate = async (req: Request, res: Response, next: NextFunction) => {
    const token = extractToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required. Please log in.' });
      return;
    }
    try {
      const payload = verifyAuthToken(token);
      const user = await db.findUserById(payload.sub);
      if (!user) {
        res.status(401).json({ error: 'Session is no longer valid. Please log in again.' });
        return;
      }
      // Never trust role from frontend or stale token; always load authoritative role from DB
      req.user = toPublicUser(user);
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }
  };

  const optionalAuth = async (req: Request, _res: Response, next: NextFunction) => {
    const token = extractToken(req);
    if (!token) {
      next();
      return;
    }
    try {
      const payload = verifyAuthToken(token);
      const user = await db.findUserById(payload.sub);
      if (user) req.user = toPublicUser(user);
    } catch {
      // Ignore invalid optional token
    }
    next();
  };

  const requireRole = (role: Role) => (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.user.role !== role) {
      res.status(403).json({ error: `Forbidden: ${role} permission required.` });
      return;
    }
    next();
  };

  return { authenticate, optionalAuth, requireRole };
}
