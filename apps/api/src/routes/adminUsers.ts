import { Router } from 'express';
import {
  CampaignStatus,
  CreativeStatus,
  DeviceStatus,
  PlaybackEventType,
  UserRole,
  UserStatus,
} from '@prisma/client';
import { z } from 'zod';
import { writeAuditLog } from '../lib/audit.js';
import { isDeviceOnline } from '../lib/playlist.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN));

const updateUserSchema = z.object({
  roles: z.array(z.nativeEnum(UserRole)).min(1).optional(),
  status: z.nativeEnum(UserStatus).optional(),
  fullName: z.string().trim().min(2).max(120).optional(),
});

adminRouter.get('/overview', async (_req, res, next) => {
  try {
    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [
      totalUsers,
      activeUsers,
      totalBusinesses,
      displayPartnerBusinesses,
      activeCategories,
      pendingCreatives,
      approvedCreatives,
      activeCampaigns,
      pendingCampaigns,
      displays,
      completedPlays24h,
      recentLogs,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
      prisma.business.count({ where: { isActive: true } }),
      prisma.business.count({ where: { isActive: true, isDisplayPartner: true } }),
      prisma.category.count({ where: { isActive: true } }),
      prisma.creative.count({ where: { status: CreativeStatus.PENDING } }),
      prisma.creative.count({ where: { status: CreativeStatus.APPROVED } }),
      prisma.campaign.count({ where: { status: CampaignStatus.ACTIVE } }),
      prisma.campaign.count({ where: { status: CampaignStatus.PENDING_APPROVAL } }),
      prisma.displayDevice.findMany({
        select: { status: true, lastSeenAt: true },
      }),
      prisma.playbackEvent.count({
        where: {
          eventType: PlaybackEventType.COMPLETED,
          occurredAt: { gte: last24h },
        },
      }),
      prisma.auditLog.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          actor: { select: { id: true, fullName: true, email: true } },
        },
      }),
    ]);

    const totalDisplays = displays.length;
    const onlineDisplays = displays.filter(
      (d) => d.status === DeviceStatus.ACTIVE && isDeviceOnline(d.lastSeenAt)
    ).length;

    res.json({
      stats: {
        totalUsers,
        activeUsers,
        totalBusinesses,
        displayPartnerBusinesses,
        activeCategories,
        pendingCreatives,
        approvedCreatives,
        activeCampaigns,
        pendingCampaigns,
        totalDisplays,
        onlineDisplays,
        completedPlays24h,
      },
      recentLogs,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/users', async (req, res, next) => {
  try {
    const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const users = await prisma.user.findMany({
      where: search
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        phone: true,
        fullName: true,
        externalMemberId: true,
        roles: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        _count: {
          select: { businesses: true },
        },
      },
    });

    res.json({ users });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/users/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = updateUserSchema.parse(req.body);
    const actorIsSuperAdmin = req.user!.roles.includes(UserRole.SUPER_ADMIN);

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw new ApiError(404, 'NOT_FOUND', 'User not found.');
    }

    if (id === req.user!.id && data.status === UserStatus.SUSPENDED) {
      throw new ApiError(400, 'INVALID_ACTION', 'You cannot suspend your own account.');
    }

    if (data.roles) {
      const touchesAdminRoles =
        data.roles.includes(UserRole.SUPER_ADMIN) ||
        data.roles.includes(UserRole.ADMIN) ||
        target.roles.includes(UserRole.SUPER_ADMIN) ||
        target.roles.includes(UserRole.ADMIN);

      if (touchesAdminRoles && !actorIsSuperAdmin) {
        throw new ApiError(
          403,
          'FORBIDDEN',
          'Only a Super Administrator can modify Admin or Super Admin roles.'
        );
      }

      if (id === req.user!.id && !data.roles.includes(UserRole.SUPER_ADMIN) && actorIsSuperAdmin) {
        throw new ApiError(
          400,
          'INVALID_ACTION',
          'You cannot remove your own SUPER_ADMIN role.'
        );
      }
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(data.roles ? { roles: data.roles } : {}),
        ...(data.status ? { status: data.status } : {}),
        ...(data.fullName ? { fullName: data.fullName } : {}),
      },
      select: {
        id: true,
        email: true,
        phone: true,
        fullName: true,
        externalMemberId: true,
        roles: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        _count: { select: { businesses: true } },
      },
    });

    await writeAuditLog({
      actorId: req.user!.id,
      action: 'ADMIN_USER_UPDATED',
      entityType: 'User',
      entityId: id,
      metadata: data,
      ipAddress: req.ip ?? null,
    });

    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/audit-logs', async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit ?? 50), 1), 200);
    const logs = await prisma.auditLog.findMany({
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        actor: { select: { id: true, fullName: true, email: true } },
      },
    });

    res.json({ logs });
  } catch (err) {
    next(err);
  }
});
