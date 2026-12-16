import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { ensureMediaStorageDir } from './lib/media.js';
import { errorHandler } from './middleware/errorHandler.js';
import { adminRouter } from './routes/adminUsers.js';
import { authRouter } from './routes/auth.js';
import { businessesRouter } from './routes/businesses.js';
import { campaignsRouter } from './routes/campaigns.js';
import { categoriesRouter } from './routes/categories.js';
import { creativesRouter } from './routes/creatives.js';
import { deviceRouter } from './routes/device.js';
import { displaysRouter } from './routes/displays.js';
import { healthRouter } from './routes/health.js';
import { reportsRouter } from './routes/reports.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  ensureMediaStorageDir();

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (env.nodeEnv !== 'production' || env.corsOrigins.length === 0) {
          return callback(null, true);
        }
        if (env.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );

  app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Local VPS media static fallback (Nginx serves /media/ directly in production)
  app.use(
    '/media',
    express.static(env.mediaStorageDir, {
      maxAge: '30d',
      acceptRanges: true,
    })
  );

  // Versioned API routes
  app.use('/api/v1', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/categories', categoriesRouter);
  app.use('/api/v1/businesses', businessesRouter);
  app.use('/api/v1/creatives', creativesRouter);
  app.use('/api/v1/campaigns', campaignsRouter);
  app.use('/api/v1/displays', displaysRouter);
  app.use('/api/v1/device', deviceRouter);
  app.use('/api/v1/reports', reportsRouter);
  app.use('/api/v1/admin', adminRouter);

  // Ensure unknown /api/* routes always return JSON 404 (never SPA HTML)
  app.use('/api', (req, res) => {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: `API route not found: ${req.method} ${req.originalUrl}`,
    });
  });

  // Serve built web frontend if available
  const webIndexPath = path.join(env.webDistDir, 'index.html');
  if (fs.existsSync(webIndexPath)) {
    app.use(express.static(env.webDistDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(webIndexPath);
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({
        service: 'jci-cast-api',
        status: 'ok',
        message:
          'API is running. Run `npm run build` to build and serve the web frontend.',
        health: '/api/v1/health',
      });
    });
  }

  app.use(errorHandler);

  return app;
}
