import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { CreativeType } from '@prisma/client';
import { env } from '../config/env.js';
import { ApiError } from '../middleware/errorHandler.js';

export const ALLOWED_MEDIA_TYPES: Record<
  string,
  { ext: string; creativeType: CreativeType }
> = {
  'image/jpeg': { ext: '.jpg', creativeType: CreativeType.IMAGE },
  'image/png': { ext: '.png', creativeType: CreativeType.IMAGE },
  'video/mp4': { ext: '.mp4', creativeType: CreativeType.VIDEO },
};

export function ensureMediaStorageDir(): string {
  fs.mkdirSync(env.mediaStorageDir, { recursive: true });
  return env.mediaStorageDir;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    try {
      const dir = ensureMediaStorageDir();
      cb(null, dir);
    } catch (err) {
      cb(err as Error, '');
    }
  },
  filename: (_req, file, cb) => {
    const info = ALLOWED_MEDIA_TYPES[file.mimetype];
    const ext = info?.ext ?? path.extname(file.originalname).toLowerCase() ?? '';
    const uniqueName = `${Date.now()}-${crypto.randomUUID()}${ext}`;
    cb(null, uniqueName);
  },
});

export const creativeUpload = multer({
  storage,
  limits: {
    fileSize: env.maxUploadMb * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MEDIA_TYPES[file.mimetype]) {
      cb(
        new ApiError(
          400,
          'UNSUPPORTED_MEDIA_TYPE',
          'Only JPG, PNG, and MP4 files are supported.'
        )
      );
      return;
    }
    cb(null, true);
  },
});

export async function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

export async function deleteMediaFile(storedFileName: string): Promise<void> {
  const safeName = path.basename(storedFileName);
  const fullPath = path.join(env.mediaStorageDir, safeName);
  try {
    await fs.promises.unlink(fullPath);
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
      console.error('[media] Failed to delete file:', fullPath, err);
    }
  }
}
