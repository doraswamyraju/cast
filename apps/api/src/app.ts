import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { healthRouter } from './routes/health.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow server-to-server, curl, and same-origin requests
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

  // Versioned API routes
  app.use('/api/v1', healthRouter);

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

  return app;
}
