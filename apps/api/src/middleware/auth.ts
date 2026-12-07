import { Request, Response, NextFunction } from 'express';
import { Permission, UserRole, hasPermission } from '@laboncall/shared';
import { prisma } from '../db/prisma.js';
import { verifySessionCookie } from '../lib/auth.js';
import { env } from '../config/env.js';

export interface AuthenticatedAdmin {
  id: bigint;
  email: string;
  fullName: string;
  role: UserRole;
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      admin?: AuthenticatedAdmin;
    }
  }
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const cookieToken = req.cookies?.loc_session as string | undefined;
    const headerToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : undefined;

    const sessionId = verifySessionCookie(cookieToken ?? headerToken);
    if (!sessionId) {
      res.status(401).json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Please sign in.' } });
      return;
    }

    const session = await prisma.adminSession.findUnique({
      where: { id: sessionId },
      include: { user: true },
    });

    if (!session || !session.user.isActive) {
      res.status(401).json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Session expired.' } });
      return;
    }

    const now = Date.now();
    const idleCutoff = session.lastActiveAt.getTime() + env.sessionIdleMinutes * 60_000;
    if (session.expiresAt.getTime() < now || idleCutoff < now) {
      await prisma.adminSession.delete({ where: { id: sessionId } }).catch(() => {});
      res.status(401).json({ ok: false, error: { code: 'SESSION_EXPIRED', message: 'Session timed out due to inactivity.' } });
      return;
    }

    await prisma.adminSession.update({
      where: { id: sessionId },
      data: { lastActiveAt: new Date() },
    });

    req.admin = {
      id: session.user.id,
      email: session.user.email,
      fullName: session.user.fullName,
      role: session.user.role as UserRole,
      sessionId,
    };
    next();
  } catch (err) {
    next(err);
  }
}

export function requirePermission(permission: Permission) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.admin) {
      res.status(401).json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Please sign in.' } });
      return;
    }
    if (!hasPermission(req.admin.role, permission)) {
      res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: 'You do not have permission for this action.' },
      });
      return;
    }
    next();
  };
}
