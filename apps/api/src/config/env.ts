import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root .env if present (safe when running from repo root or apps/api)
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
  webDistDir: path.resolve(__dirname, '../../../web/dist'),
};
