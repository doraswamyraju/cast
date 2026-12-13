import { Router } from 'express';
import { DeviceStatus } from '@prisma/client';
import { z } from 'zod';
import { writeAuditLog } from '../lib/audit.js';
import {
  buildDevicePlaylist,
  generatePairingCode,
  getPairingCodeExpiry,
  isDeviceOnline,
} from '../lib/playlist.js';
import { prisma } from '../lib/prisma.js';
import { isAdminRole, requireAuth } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';

export const displaysRouter = Router();

const createDisplaySchema = z.object({
  businessId: z.string().trim().min(1),
  name: z.string().trim().min(2).max(100),
  locationNote: z.string().trim().max(200).optional().nullable(),
  resolution: z.string().trim().max(40).optional().nullable(),
  orientation: z.enum(['LANDSCAPE', 'PORTRAIT']).optional().default('LANDSCAPE'),
});

const updateDisplaySchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  locationNote: z.string().trim().max(200).nullable().optional(),
  resolution: z.string().trim().max(40).nullable().optional(),
  orientation: z.enum(['LANDSCAPE', 'PORTRAIT']).optional(),
  status: z.enum([DeviceStatus.ACTIVE, DeviceStatus.SUSPENDED]).optional(),
});

async function createUniquePairingCode(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generatePairingCode(6);
    const existing = await prisma.displayDevice.findUnique({
      where: { pairingCode: code },
      select: { id: true },
    });
    if (!existing) return code;
  }
  throw new ApiError(500, 'PAIRING_CODE_ERROR', 'Unable to generate pairing code.');
}

displaysRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const admin = isAdminRole(req.user!.roles);

    const displays = await prisma.displayDevice.findMany({
      where: admin ? undefined : { business: { ownerId: req.user!.id } },
      orderBy: { createdAt: 'desc' },
      include: {
        business: {
          select: {
            id: true,
            name: true,
            area: true,
            city: true,
            isDisplayPartner: true,
            category: { select: { id: true, name: true } },
            owner: { select: { id: true, fullName: true, email: true } },
          },
        },
      },
    });

    const enriched = displays.map((d) => ({
      id: d.id,
      businessId: d.businessId,
      name: d.name,
      locationNote: d.locationNote,
      resolution: d.resolution,
      orientation: d.orientation,
      pairingCode: d.pairingCode,
      pairingCodeExpiresAt: d.pairingCodeExpiresAt,
      isPaired: Boolean(d.deviceTokenHash),
      status: d.status,
      lastSeenAt: d.lastSeenAt,
      lastIp: d.lastIp,
      playerVersion: d.playerVersion,
      isOnline: d.status === DeviceStatus.ACTIVE && isDeviceOnline(d.lastSeenAt),
      createdAt: d.createdAt,
      business: d.business,
    }));

    res.json({ displays: enriched });
  } catch (err) {
    next(err);
  }
});

displaysRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const data = createDisplaySchema.parse(req.body);
    const admin = isAdminRole(req.user!.roles);

    const business = await prisma.business.findUnique({
      where: { id: data.businessId },
    });
    if (!business) {
      throw new ApiError(404, 'BUSINESS_NOT_FOUND', 'Business not found.');
    }
    if (!admin && business.ownerId !== req.user!.id) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'You can only register displays for your own businesses.'
      );
    }

    // Auto-enable Display Partner flag on the business if admin or owner registers a monitor
    if (!business.isDisplayPartner) {
      await prisma.business.update({
        where: { id: business.id },
        data: { isDisplayPartner: true },
      });
    }

    const pairingCode = await createUniquePairingCode();
    const display = await prisma.displayDevice.create({
      data: {
        businessId: business.id,
        name: data.name,
        locationNote: data.locationNote ?? null,
        resolution: data.resolution ?? '1920x1080',
        orientation: data.orientation,
        pairingCode,
        pairingCodeExpiresAt: getPairingCodeExpiry(24),
        status: DeviceStatus.PENDING_PAIRING,
      },
      include: {
        business: {
          select: {
            id: true,
            name: true,
            area: true,
            city: true,
            isDisplayPartner: true,
            category: { select: { id: true, name: true } },
            owner: { select: { id: true, fullName: true, email: true } },
          },
        },
      },
    });

    await writeAuditLog({
      actorId: req.user!.id,
      action: 'DISPLAY_REGISTERED',
      entityType: 'DisplayDevice',
      entityId: display.id,
      metadata: { name: display.name, businessId: business.id },
      ipAddress: req.ip ?? null,
    });

    res.status(201).json({
      display: {
        ...display,
        deviceTokenHash: undefined,
        isPaired: false,
        isOnline: false,
      },
    });
  } catch (err) {
    next(err);
  }
});

displaysRouter.post('/:id/regenerate-code', requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.displayDevice.findUnique({
      where: { id },
      include: { business: { select: { ownerId: true } } },
    });
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'Display monitor not found.');
    }

    const admin = isAdminRole(req.user!.roles);
    if (!admin && existing.business.ownerId !== req.user!.id) {
      throw new ApiError(403, 'FORBIDDEN', 'Not permitted for this display.');
    }

    const pairingCode = await createUniquePairingCode();
    const updated = await prisma.displayDevice.update({
      where: { id },
      data: {
        pairingCode,
        pairingCodeExpiresAt: getPairingCodeExpiry(24),
        deviceTokenHash: null,
        status: DeviceStatus.PENDING_PAIRING,
      },
    });

    await writeAuditLog({
      actorId: req.user!.id,
      action: 'DISPLAY_PAIRING_RESET',
      entityType: 'DisplayDevice',
      entityId: id,
      metadata: { name: updated.name },
      ipAddress: req.ip ?? null,
    });

    res.json({
      id: updated.id,
      pairingCode: updated.pairingCode,
      pairingCodeExpiresAt: updated.pairingCodeExpiresAt,
      status: updated.status,
    });
  } catch (err) {
    next(err);
  }
});

displaysRouter.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.displayDevice.findUnique({
      where: { id },
      include: { business: { select: { ownerId: true } } },
    });
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'Display monitor not found.');
    }

    const admin = isAdminRole(req.user!.roles);
    if (!admin && existing.business.ownerId !== req.user!.id) {
      throw new ApiError(403, 'FORBIDDEN', 'Not permitted for this display.');
    }

    const data = updateDisplaySchema.parse(req.body);

    if (data.status && !admin) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'Only an administrator can suspend or reactivate a display.'
      );
    }

    const nextStatus =
      data.status === DeviceStatus.ACTIVE && !existing.deviceTokenHash
        ? DeviceStatus.PENDING_PAIRING
        : data.status;

    const updated = await prisma.displayDevice.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.locationNote !== undefined ? { locationNote: data.locationNote } : {}),
        ...(data.resolution !== undefined ? { resolution: data.resolution } : {}),
        ...(data.orientation !== undefined ? { orientation: data.orientation } : {}),
        ...(nextStatus !== undefined ? { status: nextStatus } : {}),
      },
    });

    await writeAuditLog({
      actorId: req.user!.id,
      action:
        data.status === DeviceStatus.SUSPENDED
          ? 'DISPLAY_SUSPENDED'
          : data.status === DeviceStatus.ACTIVE
            ? 'DISPLAY_ACTIVATED'
            : 'DISPLAY_UPDATED',
      entityType: 'DisplayDevice',
      entityId: id,
      metadata: data,
      ipAddress: req.ip ?? null,
    });

    res.json({
      display: {
        ...updated,
        deviceTokenHash: undefined,
        isPaired: Boolean(updated.deviceTokenHash),
        isOnline:
          updated.status === DeviceStatus.ACTIVE && isDeviceOnline(updated.lastSeenAt),
      },
    });
  } catch (err) {
    next(err);
  }
});

displaysRouter.get('/:id/playlist-preview', requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.displayDevice.findUnique({
      where: { id },
      include: { business: { select: { ownerId: true, name: true, area: true } } },
    });
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'Display monitor not found.');
    }

    const admin = isAdminRole(req.user!.roles);
    if (!admin && existing.business.ownerId !== req.user!.id) {
      throw new ApiError(403, 'FORBIDDEN', 'Not permitted for this display.');
    }

    const playlist = await buildDevicePlaylist(id);
    res.json({
      device: {
        id: existing.id,
        name: existing.name,
        businessName: existing.business.name,
        area: existing.business.area,
        status: existing.status,
      },
      playlist,
    });
  } catch (err) {
    next(err);
  }
});

displaysRouter.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.displayDevice.findUnique({
      where: { id },
      include: { business: { select: { ownerId: true } } },
    });
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'Display monitor not found.');
    }

    const admin = isAdminRole(req.user!.roles);
    if (!admin && existing.business.ownerId !== req.user!.id) {
      throw new ApiError(403, 'FORBIDDEN', 'Not permitted for this display.');
    }

    await prisma.displayDevice.delete({ where: { id } });

    await writeAuditLog({
      actorId: req.user!.id,
      action: 'DISPLAY_DELETED',
      entityType: 'DisplayDevice',
      entityId: id,
      metadata: { name: existing.name },
      ipAddress: req.ip ?? null,
    });

    res.json({ status: 'deleted', id });
  } catch (err) {
    next(err);
  }
});
