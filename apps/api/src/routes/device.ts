import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { DeviceStatus, PlaybackEventType, type DisplayDevice } from '@prisma/client';
import { z } from 'zod';
import { writeAuditLog } from '../lib/audit.js';
import { hashToken } from '../lib/jwt.js';
import { buildDevicePlaylist } from '../lib/playlist.js';
import { prisma } from '../lib/prisma.js';
import { ApiError } from '../middleware/errorHandler.js';

export const deviceRouter = Router();

interface DeviceRequest extends Request {
  device?: DisplayDevice & {
    business: { id: string; name: string; area: string; city: string };
  };
}

const pairSchema = z.object({
  pairingCode: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.string().min(4).max(12)),
  playerVersion: z.string().trim().max(40).optional(),
  resolution: z.string().trim().max(40).optional(),
});

const heartbeatSchema = z.object({
  playerVersion: z.string().trim().max(40).optional(),
  resolution: z.string().trim().max(40).optional(),
});

const eventsSchema = z.object({
  events: z
    .array(
      z.object({
        campaignId: z.string().trim().min(1),
        creativeId: z.string().trim().min(1),
        eventType: z.nativeEnum(PlaybackEventType),
        durationPlayedSec: z.coerce.number().int().min(0).max(3600).optional(),
        occurredAt: z.coerce.date().optional(),
      })
    )
    .min(1)
    .max(100),
});

async function requireDeviceAuth(
  req: DeviceRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawToken =
      String(req.headers['x-device-token'] ?? '').trim() ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice(7).trim()
        : '');

    if (!rawToken) {
      throw new ApiError(401, 'DEVICE_UNAUTHORIZED', 'Device token is required.');
    }

    const tokenHash = hashToken(rawToken);
    const device = await prisma.displayDevice.findUnique({
      where: { deviceTokenHash: tokenHash },
      include: {
        business: { select: { id: true, name: true, area: true, city: true } },
      },
    });

    if (!device) {
      throw new ApiError(
        401,
        'DEVICE_TOKEN_INVALID',
        'Device token is invalid or has been reset. Re-pair this screen.'
      );
    }

    if (device.status === DeviceStatus.SUSPENDED) {
      throw new ApiError(
        403,
        'DEVICE_SUSPENDED',
        'This display has been suspended by the administrator.'
      );
    }

    req.device = device;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Exchange a 6-character pairing code for a long-lived revocable device token.
 */
deviceRouter.post('/pair', async (req, res, next) => {
  try {
    const data = pairSchema.parse(req.body);

    const device = await prisma.displayDevice.findUnique({
      where: { pairingCode: data.pairingCode },
      include: {
        business: { select: { id: true, name: true, area: true, city: true } },
      },
    });

    if (!device) {
      throw new ApiError(404, 'INVALID_PAIRING_CODE', 'Pairing code not found.');
    }

    if (device.status === DeviceStatus.SUSPENDED) {
      throw new ApiError(
        403,
        'DEVICE_SUSPENDED',
        'This display is suspended and cannot be paired.'
      );
    }

    if (device.pairingCodeExpiresAt && device.pairingCodeExpiresAt < new Date()) {
      throw new ApiError(
        410,
        'PAIRING_CODE_EXPIRED',
        'Pairing code has expired. Regenerate a new code from the dashboard.'
      );
    }

    const deviceToken = crypto.randomBytes(36).toString('hex');
    const tokenHash = hashToken(deviceToken);

    const updated = await prisma.displayDevice.update({
      where: { id: device.id },
      data: {
        deviceTokenHash: tokenHash,
        pairingCode: null,
        pairingCodeExpiresAt: null,
        status: DeviceStatus.ACTIVE,
        lastSeenAt: new Date(),
        lastIp: req.ip ?? null,
        playerVersion: data.playerVersion ?? device.playerVersion ?? 'web-player-0.4',
        resolution: data.resolution ?? device.resolution,
      },
    });

    await writeAuditLog({
      action: 'DISPLAY_PAIRED',
      entityType: 'DisplayDevice',
      entityId: device.id,
      metadata: {
        name: device.name,
        businessName: device.business.name,
        playerVersion: updated.playerVersion,
      },
      ipAddress: req.ip ?? null,
    });

    res.json({
      deviceToken,
      device: {
        id: device.id,
        name: device.name,
        businessName: device.business.name,
        area: device.business.area,
        city: device.business.city,
        status: updated.status,
      },
    });
  } catch (err) {
    next(err);
  }
});

deviceRouter.post('/heartbeat', requireDeviceAuth, async (req: DeviceRequest, res, next) => {
  try {
    const data = heartbeatSchema.parse(req.body ?? {});
    const device = req.device!;

    await prisma.displayDevice.update({
      where: { id: device.id },
      data: {
        lastSeenAt: new Date(),
        lastIp: req.ip ?? null,
        ...(data.playerVersion ? { playerVersion: data.playerVersion } : {}),
        ...(data.resolution ? { resolution: data.resolution } : {}),
      },
    });

    res.json({
      status: 'ok',
      deviceStatus: device.status,
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

deviceRouter.get('/playlist', requireDeviceAuth, async (req: DeviceRequest, res, next) => {
  try {
    const device = req.device!;

    await prisma.displayDevice.update({
      where: { id: device.id },
      data: {
        lastSeenAt: new Date(),
        lastIp: req.ip ?? null,
      },
    });

    const playlist = await buildDevicePlaylist(device.id);

    res.json({
      device: {
        id: device.id,
        name: device.name,
        businessName: device.business.name,
        area: device.business.area,
        city: device.business.city,
        status: device.status,
      },
      ...playlist,
    });
  } catch (err) {
    next(err);
  }
});

deviceRouter.post('/events', requireDeviceAuth, async (req: DeviceRequest, res, next) => {
  try {
    const { events } = eventsSchema.parse(req.body);
    const device = req.device!;

    // Validate referenced campaign & creative IDs exist so stale offline batches never fail whole sync
    const campaignIds = Array.from(new Set(events.map((e) => e.campaignId)));
    const creativeIds = Array.from(new Set(events.map((e) => e.creativeId)));

    const [validCampaigns, validCreatives] = await Promise.all([
      prisma.campaign.findMany({
        where: { id: { in: campaignIds } },
        select: { id: true },
      }),
      prisma.creative.findMany({
        where: { id: { in: creativeIds } },
        select: { id: true },
      }),
    ]);

    const validCampaignSet = new Set(validCampaigns.map((c) => c.id));
    const validCreativeSet = new Set(validCreatives.map((c) => c.id));

    const rows = events
      .filter(
        (e) => validCampaignSet.has(e.campaignId) && validCreativeSet.has(e.creativeId)
      )
      .map((e) => ({
        deviceId: device.id,
        campaignId: e.campaignId,
        creativeId: e.creativeId,
        eventType: e.eventType,
        durationPlayedSec: e.durationPlayedSec ?? null,
        occurredAt: e.occurredAt ?? new Date(),
      }));

    if (rows.length > 0) {
      await prisma.playbackEvent.createMany({ data: rows });
    }

    await prisma.displayDevice.update({
      where: { id: device.id },
      data: { lastSeenAt: new Date(), lastIp: req.ip ?? null },
    });

    res.status(201).json({
      accepted: rows.length,
      ignored: events.length - rows.length,
    });
  } catch (err) {
    next(err);
  }
});
