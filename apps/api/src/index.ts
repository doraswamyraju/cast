import { createApp } from './app.js';
import { env } from './config/env.js';

const app = createApp();

const server = app.listen(env.port, env.host, () => {
  console.log(
    `[jci-cast-api] Listening on http://${env.host}:${env.port} (${env.nodeEnv})`
  );
});

const shutdown = (signal: string) => {
  console.log(`[jci-cast-api] Received ${signal}, shutting down gracefully...`);
  server.close(() => {
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
