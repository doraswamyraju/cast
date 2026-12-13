import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

declare global {
  // eslint-disable-next-line no-var
  var __jciCastPrisma: PrismaClient | undefined;
}

export const prisma =
  globalThis.__jciCastPrisma ??
  new PrismaClient({
    log: env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.nodeEnv !== 'production') {
  globalThis.__jciCastPrisma = prisma;
}
