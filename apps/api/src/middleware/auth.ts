import type { NextFunction, Request, Response } from 'express';
import { UserRole, UserStatus } from '@prisma/client';
import { verifyAccessToken } from '../lib/jwt.js';
import { prisma } from '../lib/prisma.js';
import { ApiError } from './errorHandler.js';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  roles: UserRole[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function isAdminRole(roles: UserRole[]): boolean {
  return roles.includes(UserRole.SUPER_ADMIN) || roles.includes(UserRole.ADMIN);
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication token is required.');
    }

    const token = authHeader.slice(7).trim();
    const payload = verifyAccessToken(token);

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        roles: true,
        status: true,
      },
    });

    if (!user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'User account not found.');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ApiError(403, 'ACCOUNT_SUSPENDED', 'Your account is currently suspended.');
    }

    req.user = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      roles: user.roles,
    };
    next();
  } catch (err) {
    if (err instanceof ApiError) {
      next(err);
      return;
    }
    next(new ApiError(401, 'INVALID_TOKEN', 'Invalid or expired authentication token.'));
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new ApiError(401, 'UNAUTHORIZED', 'Authentication is required.'));
      return;
    }

    const hasRole = req.user.roles.some((role) => allowedRoles.includes(role));
    if (!hasRole) {
      next(
        new ApiError(
          403,
          'FORBIDDEN',
          'You do not have permission to perform this action.'
        )
      );
      return;
    }

    next();
  };
}
