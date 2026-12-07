import { Router } from 'express';
import { prisma } from '../db/prisma.js';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      ok: true,
      data: {
        status: 'healthy',
        service: 'laboncall-api',
        timestamp: new Date().toISOString(),
      },
    });
  } catch (err) {
    res.status(503).json({
      ok: false,
      error: {
        code: 'DB_UNAVAILABLE',
        message: err instanceof Error ? err.message : 'Database connection error',
      },
    });
  }
});
