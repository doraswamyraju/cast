import { Router } from 'express';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';

export const healthRouter = Router();

const startedAt = new Date().toISOString();

healthRouter.get('/health', async (_req, res) => {
  let database: 'connected' | 'disconnected' = 'disconnected';
  try {
    await prisma.$queryRaw`SELECT 1`;
    database = 'connected';
  } catch {
    database = 'disconnected';
  }

  res.json({
    status: database === 'connected' ? 'ok' : 'degraded',
    service: 'jci-cast-api',
    version: '0.3.0',
    environment: env.nodeEnv,
    port: env.port,
    database,
    uptimeSeconds: Math.floor(process.uptime()),
    startedAt,
    timestamp: new Date().toISOString(),
  });
});
