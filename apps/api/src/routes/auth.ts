import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router, type Request } from 'express';
import { UserRole, UserStatus, type User } from '@prisma/client';
import { z } from 'zod';
import { env } from '../config/env.js';
import { writeAuditLog } from '../lib/audit.js';
import {
  isFirebaseGoogleEnabled,
  verifyFirebaseIdToken,
} from '../lib/firebase.js';
import {
  generateRefreshToken,
  getRefreshTokenExpiry,
  hashToken,
  signAccessToken,
} from '../lib/jwt.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';

export const authRouter = Router();

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  phone: z
    .string()
    .trim()
    .min(8, 'Phone must be at least 8 digits')
    .max(20)
    .optional()
    .or(z.literal('')),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(100),
  isDisplayPartner: z.boolean().optional().default(false),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Email or phone is required'),
  password: z.string().min(1, 'Password is required'),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10, 'Refresh token is required'),
});

const externalExchangeSchema = z.object({
  externalMemberId: z.string().trim().min(1).max(120),
  email: z.string().trim().email().toLowerCase(),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(8).max(20).optional(),
  isDisplayPartner: z.boolean().optional(),
});

const firebaseAuthSchema = z.object({
  idToken: z.string().min(20, 'Firebase ID token is required'),
});

function sanitizeUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    fullName: user.fullName,
    externalMemberId: user.externalMemberId,
    avatarUrl: user.avatarUrl,
    roles: user.roles,
    status: user.status,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

async function issueTokenPair(user: User) {
  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    roles: user.roles,
  });

  const refreshToken = generateRefreshToken();
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt: getRefreshTokenExpiry(),
    },
  });

  return { accessToken, refreshToken };
}

function getClientIp(req: Request): string | null {
  return req.ip ?? req.socket.remoteAddress ?? null;
}

/**
 * Exposes public Firebase Web App config so the frontend renders
 * "Continue with Google" automatically once configured in VPS .env.
 */
authRouter.get('/config', (_req, res) => {
  const googleAuthEnabled = isFirebaseGoogleEnabled();
  res.json({
    googleAuthEnabled,
    firebase: googleAuthEnabled ? env.firebase : null,
  });
});

/**
 * Sign in or register via Firebase Google OAuth 2.0 ID token.
 * Also usable directly by your JCI Members App if it authenticates via Firebase.
 */
authRouter.post('/firebase', async (req, res, next) => {
  try {
    const { idToken } = firebaseAuthSchema.parse(req.body);
    const verified = await verifyFirebaseIdToken(idToken);

    let user = await prisma.user.findFirst({
      where: {
        OR: [{ firebaseUid: verified.uid }, { email: verified.email }],
      },
    });

    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      user = await prisma.user.create({
        data: {
          email: verified.email,
          fullName: verified.fullName,
          firebaseUid: verified.uid,
          avatarUrl: verified.avatarUrl,
          roles: [UserRole.ADVERTISER],
          lastLoginAt: new Date(),
        },
      });
    } else {
      if (user.status !== UserStatus.ACTIVE) {
        throw new ApiError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended.');
      }

      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          firebaseUid: verified.uid,
          avatarUrl: verified.avatarUrl ?? user.avatarUrl,
          lastLoginAt: new Date(),
        },
      });
    }

    const tokens = await issueTokenPair(user);

    await writeAuditLog({
      actorId: user.id,
      action: isNewUser ? 'AUTH_GOOGLE_REGISTER' : 'AUTH_GOOGLE_LOGIN',
      entityType: 'User',
      entityId: user.id,
      metadata: { email: user.email },
      ipAddress: getClientIp(req),
    });

    res.status(isNewUser ? 201 : 200).json({
      user: sanitizeUser(user),
      ...tokens,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/register', async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const phone = data.phone ? data.phone : null;

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email: data.email }, ...(phone ? [{ phone }] : [])],
      },
    });

    if (existing) {
      throw new ApiError(
        409,
        'USER_EXISTS',
        'An account with this email or phone number already exists.'
      );
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const roles: UserRole[] = [UserRole.ADVERTISER];
    if (data.isDisplayPartner) {
      roles.push(UserRole.DISPLAY_PARTNER);
    }

    const user = await prisma.user.create({
      data: {
        fullName: data.fullName,
        email: data.email,
        phone,
        passwordHash,
        roles,
        lastLoginAt: new Date(),
      },
    });

    const tokens = await issueTokenPair(user);

    await writeAuditLog({
      actorId: user.id,
      action: 'AUTH_REGISTER',
      entityType: 'User',
      entityId: user.id,
      metadata: { roles: user.roles },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      user: sanitizeUser(user),
      ...tokens,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const normalized = data.identifier.toLowerCase();

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: normalized }, { phone: data.identifier }],
      },
    });

    if (!user || !user.passwordHash) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email/phone or password.');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ApiError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended.');
    }

    const valid = await bcrypt.compare(data.password, user.passwordHash);
    if (!valid) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email/phone or password.');
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const tokens = await issueTokenPair(updatedUser);

    await writeAuditLog({
      actorId: updatedUser.id,
      action: 'AUTH_LOGIN',
      entityType: 'User',
      entityId: updatedUser.id,
      ipAddress: getClientIp(req),
    });

    res.json({
      user: sanitizeUser(updatedUser),
      ...tokens,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);
    const tokenHash = hashToken(refreshToken);

    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired.');
    }

    if (stored.user.status !== UserStatus.ACTIVE) {
      throw new ApiError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended.');
    }

    // Rotate refresh token
    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await issueTokenPair(stored.user);

    res.json({
      user: sanitizeUser(stored.user),
      ...tokens,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    const parsed = refreshSchema.safeParse(req.body);
    if (parsed.success) {
      const tokenHash = hashToken(parsed.data.refreshToken);
      await prisma.refreshToken.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    res.json({ status: 'ok' });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      include: {
        _count: {
          select: { businesses: true },
        },
      },
    });

    if (!user) {
      throw new ApiError(404, 'NOT_FOUND', 'User not found.');
    }

    res.json({
      user: {
        ...sanitizeUser(user),
        businessCount: user._count.businesses,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Server-to-server SSO bridge for the existing JCI Members App.
 * Requires header: `X-Integration-Key: <JCI_INTEGRATION_KEY>`
 */
authRouter.post('/external-exchange', async (req, res, next) => {
  try {
    if (!env.jciIntegrationKey) {
      throw new ApiError(
        503,
        'INTEGRATION_NOT_CONFIGURED',
        'JCI Members App integration key is not configured on this server.'
      );
    }

    const providedKey = String(req.headers['x-integration-key'] ?? '');
    const expectedBuf = Buffer.from(env.jciIntegrationKey);
    const providedBuf = Buffer.from(providedKey);

    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      throw new ApiError(401, 'INVALID_INTEGRATION_KEY', 'Invalid integration key.');
    }

    const data = externalExchangeSchema.parse(req.body);

    let user = await prisma.user.findFirst({
      where: {
        OR: [{ externalMemberId: data.externalMemberId }, { email: data.email }],
      },
    });

    if (!user) {
      const roles: UserRole[] = [UserRole.ADVERTISER];
      if (data.isDisplayPartner) roles.push(UserRole.DISPLAY_PARTNER);

      user = await prisma.user.create({
        data: {
          externalMemberId: data.externalMemberId,
          email: data.email,
          fullName: data.fullName,
          phone: data.phone ?? null,
          roles,
          lastLoginAt: new Date(),
        },
      });
    } else {
      if (user.status !== UserStatus.ACTIVE) {
        throw new ApiError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended.');
      }

      const nextRoles = new Set<UserRole>(user.roles);
      if (data.isDisplayPartner) nextRoles.add(UserRole.DISPLAY_PARTNER);

      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          externalMemberId: data.externalMemberId,
          fullName: data.fullName,
          phone: data.phone ?? user.phone,
          roles: Array.from(nextRoles),
          lastLoginAt: new Date(),
        },
      });
    }

    const tokens = await issueTokenPair(user);

    await writeAuditLog({
      actorId: user.id,
      action: 'EXTERNAL_AUTH_EXCHANGE',
      entityType: 'User',
      entityId: user.id,
      metadata: { externalMemberId: data.externalMemberId },
      ipAddress: getClientIp(req),
    });

    res.json({
      user: sanitizeUser(user),
      ...tokens,
    });
  } catch (err) {
    next(err);
  }
});
