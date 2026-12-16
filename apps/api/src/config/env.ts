import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root .env if present (works from both src/ and dist/)
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config();

const parseOrigins = (raw: string | undefined): string[] => {
  if (!raw) return [];
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
};

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 5095),
  host: process.env.HOST ?? '0.0.0.0',
  appUrl: process.env.APP_URL ?? 'http://localhost:5095',
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
  mediaStorageDir:
    process.env.MEDIA_STORAGE_DIR ??
    path.resolve(__dirname, '../../../../storage/media'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB ?? 80),
  webDistDir: path.resolve(__dirname, '../../../web/dist'),
  databaseUrl: process.env.DATABASE_URL ?? '',
  jwtSecret: process.env.JWT_SECRET ?? 'dev-only-jwt-secret-change-me',
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET ?? 'dev-only-refresh-secret-change-me',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '1h',
  jwtRefreshExpiresDays: Number(process.env.JWT_REFRESH_EXPIRES_DAYS ?? 30),
  jciIntegrationKey: process.env.JCI_INTEGRATION_KEY ?? '',
  firebase: {
    apiKey: (process.env.FIREBASE_API_KEY ?? '').trim(),
    authDomain: (process.env.FIREBASE_AUTH_DOMAIN ?? '').trim(),
    projectId: (process.env.FIREBASE_PROJECT_ID ?? '').trim(),
    appId: (process.env.FIREBASE_APP_ID ?? '').trim(),
  },
};
