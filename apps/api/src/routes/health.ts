import { Router } from 'express';
import { env } from '../config/env.js';

export const healthRouter = Router();

const startedAt = new Date().toISOString();

healthRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'jci-cast-api',
    version: '0.1.0',
    environment: env.nodeEnv,
    port: env.port,
    uptimeSeconds: Math.floor(process.uptime()),
    startedAt,
    timestamp: new Date().toISOString(),
  });
});
