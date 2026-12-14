import { Router } from 'express';
import {
  CampaignStatus,
  CampaignTargetMode,
  CreativeStatus,
  DeviceStatus,
} from '@prisma/client';
import { z } from 'zod';
import { writeAuditLog } from '../lib/audit.js';
import { isDeviceOnline } from '../lib/playlist.js';
import { prisma } from '../lib/prisma.js';
import { isAdminRole, requireAuth } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';

export const campaignsRouter = Router();

const createCampaignSchema = z.object({
  businessId: z.string().trim().min(1),
  creativeId: z.string().trim().min(1),
  name: z.string().trim().min(2).max(140),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  displayDurationSec: z.coerce.number().int().min(5).max(120).default(15),
  priority: z.coerce.number().int().min(1).max(10).default(1),
  targetMode: z.nativeEnum(CampaignTargetMode).default(CampaignTargetMode.ALL),
  targetAreas: z.array(z.string().trim().min(1)).optional().default([]),
  targetCategoryIds: z.array(z.string().trim().min(1)).optional().default([]),
  targetBusinessIds: z.array(z.string().trim().min(1)).optional().default([]),
  targetDeviceIds: z.array(z.string().trim().min(1)).optional().default([]),
  notes: z.string().trim().max(400).optional().nullable(),
  activateImmediately: z.boolean().optional().default(false),
});

const updateCampaignSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  displayDurationSec: z.coerce.number().int().min(5).max(120).optional(),
  priority: z.coerce.number().int().min(1).max(10).optional(),
  targetMode: z.nativeEnum(CampaignTargetMode).optional(),
  targetAreas: z.array(z.string().trim().min(1)).optional(),
  targetCategoryIds: z.array(z.string().trim().min(1)).optional(),
  targetBusinessIds: z.array(z.string().trim().min(1)).optional(),
  targetDeviceIds: z.array(z.string().trim().min(1)).optional(),
  status: z.nativeEnum(CampaignStatus).optional(),
  notes: z.string().trim().max(400).nullable().optional(),
  rejectionReason: z.string().trim().max(300).nullable().optional(),
});

const CAMPAIGN_INCLUDE = {
  business: { select: { id: true, name: true, area: true, ownerId: true } },
  creative: {
    select: {
      id: true,
      title: true,
      type: true,
      publicUrl: true,
      status: true,
      defaultDurationSec: true,
    },
  },
  createdBy: { select: { id: true, fullName: true, email: true } },
  approvedBy: { select: { id: true, fullName: true, email: true } },
};

/**
 * Provides targeting options (areas, categories, display partner locations)
 * for both the Web Portal and the existing JCI Members App.
 */
campaignsRouter.get('/targeting-options', requireAuth, async (_req, res, next) => {
  try {
    const [categories, displayPartners, rawDisplays] = await Promise.all([
      prisma.category.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, slug: true },
      }),
      prisma.business.findMany({
        where: { isActive: true, isDisplayPartner: true },
        orderBy: [{ area: 'asc' }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          area: true,
          city: true,
          category: { select: { id: true, name: true } },
        },
      }),
      prisma.displayDevice.findMany({
        where: {
          status: { not: DeviceStatus.SUSPENDED },
          business: { isActive: true },
        },
        orderBy: [{ business: { area: 'asc' } }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          locationNote: true,
          resolution: true,
          status: true,
          lastSeenAt: true,
          business: {
            select: {
              id: true,
              name: true,
              area: true,
              city: true,
              category: { select: { id: true, name: true } },
            },
          },
        },
      }),
    ]);

    const areas = Array.from(
      new Set(displayPartners.map((b) => b.area.trim()).filter(Boolean))
    ).sort();

    const displays = rawDisplays.map((d) => ({
      id: d.id,
      name: d.name,
      locationNote: d.locationNote,
      resolution: d.resolution,
      status: d.status,
      isOnline: d.status === DeviceStatus.ACTIVE && isDeviceOnline(d.lastSeenAt),
      businessId: d.business.id,
      businessName: d.business.name,
      area: d.business.area,
      city: d.business.city,
      categoryName: d.business.category?.name ?? null,
    }));

    res.json({
      areas,
      categories,
      displayPartners,
      displays,
    });
  } catch (err) {
    next(err);
  }
});

campaignsRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const admin = isAdminRole(req.user!.roles);
    const statusParam =
      typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
    const validStatus = Object.values(CampaignStatus).includes(
      statusParam as CampaignStatus
    )
      ? (statusParam as CampaignStatus)
      : undefined;

    const campaigns = await prisma.campaign.findMany({
      where: {
        ...(!admin ? { business: { ownerId: req.user!.id } } : {}),
        ...(validStatus ? { status: validStatus } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: CAMPAIGN_INCLUDE,
    });

    res.json({ campaigns });
  } catch (err) {
    next(err);
  }
});

campaignsRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const data = createCampaignSchema.parse(req.body);

    if (data.endDate < data.startDate) {
      throw new ApiError(
        400,
        'INVALID_DATE_RANGE',
        'Campaign end date must be on or after the start date.'
      );
    }

    const admin = isAdminRole(req.user!.roles);

    const [business, creative] = await Promise.all([
      prisma.business.findUnique({ where: { id: data.businessId } }),
      prisma.creative.findUnique({ where: { id: data.creativeId } }),
    ]);

    if (!business) {
      throw new ApiError(404, 'BUSINESS_NOT_FOUND', 'Selected business not found.');
    }
    if (!admin && business.ownerId !== req.user!.id) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'You can only create campaigns for your own businesses.'
      );
    }
    if (!creative || creative.businessId !== business.id) {
      throw new ApiError(
        400,
        'INVALID_CREATIVE',
        'Selected creative does not belong to this business.'
      );
    }
    if (creative.status === CreativeStatus.REJECTED) {
      throw new ApiError(
        400,
        'CREATIVE_REJECTED',
        'Cannot create a campaign using a rejected creative.'
      );
    }

    const canActivateNow =
      admin &&
      data.activateImmediately &&
      creative.status === CreativeStatus.APPROVED;

    const campaign = await prisma.campaign.create({
      data: {
        businessId: business.id,
        creativeId: creative.id,
        createdById: req.user!.id,
        name: data.name,
        startDate: data.startDate,
        endDate: data.endDate,
        displayDurationSec: data.displayDurationSec,
        priority: admin ? data.priority : 1,
        targetMode: data.targetMode,
        targetAreas:
          data.targetMode === CampaignTargetMode.AREAS ? data.targetAreas : [],
        targetCategoryIds:
          data.targetMode === CampaignTargetMode.CATEGORIES
            ? data.targetCategoryIds
            : [],
        targetBusinessIds:
          data.targetMode === CampaignTargetMode.BUSINESSES
            ? data.targetBusinessIds
            : [],
        targetDeviceIds:
          data.targetMode === CampaignTargetMode.DEVICES
            ? data.targetDeviceIds
            : [],
        notes: data.notes ?? null,
        status: canActivateNow
          ? CampaignStatus.ACTIVE
          : CampaignStatus.PENDING_APPROVAL,
        approvedById: canActivateNow ? req.user!.id : null,
        approvedAt: canActivateNow ? new Date() : null,
      },
      include: CAMPAIGN_INCLUDE,
    });

    await writeAuditLog({
      actorId: req.user!.id,
      action: 'CAMPAIGN_CREATED',
      entityType: 'Campaign',
      entityId: campaign.id,
      metadata: {
        name: campaign.name,
        status: campaign.status,
        targetMode: campaign.targetMode,
      },
      ipAddress: req.ip ?? null,
    });

    res.status(201).json({ campaign });
  } catch (err) {
    next(err);
  }
});

campaignsRouter.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.campaign.findUnique({
      where: { id },
      include: {
        business: { select: { ownerId: true } },
        creative: { select: { status: true } },
      },
    });

    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'Campaign not found.');
    }

    const admin = isAdminRole(req.user!.roles);
    if (!admin && existing.business.ownerId !== req.user!.id) {
      throw new ApiError(403, 'FORBIDDEN', 'You can only modify your own campaigns.');
    }

    const data = updateCampaignSchema.parse(req.body);

    const nextStart = data.startDate ?? existing.startDate;
    const nextEnd = data.endDate ?? existing.endDate;
    if (nextEnd < nextStart) {
      throw new ApiError(
        400,
        'INVALID_DATE_RANGE',
        'Campaign end date must be on or after the start date.'
      );
    }

    // Status transition guards
    if (data.status) {
      if (
        !admin &&
        data.status !== CampaignStatus.PAUSED &&
        data.status !== CampaignStatus.PENDING_APPROVAL
      ) {
        throw new ApiError(
          403,
          'FORBIDDEN',
          'Only an administrator can approve, activate, or reject campaigns.'
        );
      }

      if (
        data.status === CampaignStatus.ACTIVE &&
        existing.creative.status !== CreativeStatus.APPROVED
      ) {
        throw new ApiError(
          400,
          'CREATIVE_NOT_APPROVED',
          'Approve the linked creative before activating this campaign.'
        );
      }
    }

    const campaign = await prisma.campaign.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.startDate !== undefined ? { startDate: data.startDate } : {}),
        ...(data.endDate !== undefined ? { endDate: data.endDate } : {}),
        ...(data.displayDurationSec !== undefined
          ? { displayDurationSec: data.displayDurationSec }
          : {}),
        ...(admin && data.priority !== undefined ? { priority: data.priority } : {}),
        ...(data.targetMode !== undefined ? { targetMode: data.targetMode } : {}),
        ...(data.targetAreas !== undefined ? { targetAreas: data.targetAreas } : {}),
        ...(data.targetCategoryIds !== undefined
          ? { targetCategoryIds: data.targetCategoryIds }
          : {}),
        ...(data.targetBusinessIds !== undefined
          ? { targetBusinessIds: data.targetBusinessIds }
          : {}),
        ...(data.targetDeviceIds !== undefined
          ? { targetDeviceIds: data.targetDeviceIds }
          : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
        ...(data.status !== undefined
          ? {
              status: data.status,
              ...(data.status === CampaignStatus.ACTIVE
                ? {
                    approvedById: req.user!.id,
                    approvedAt: new Date(),
                    rejectionReason: null,
                  }
                : {}),
              ...(data.status === CampaignStatus.REJECTED
                ? { rejectionReason: data.rejectionReason ?? 'Rejected by admin' }
                : {}),
            }
          : {}),
      },
      include: CAMPAIGN_INCLUDE,
    });

    await writeAuditLog({
      actorId: req.user!.id,
      action: data.status ? `CAMPAIGN_${data.status}` : 'CAMPAIGN_UPDATED',
      entityType: 'Campaign',
      entityId: campaign.id,
      metadata: {
        name: campaign.name,
        status: campaign.status,
      },
      ipAddress: req.ip ?? null,
    });

    res.json({ campaign });
  } catch (err) {
    next(err);
  }
});

campaignsRouter.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.campaign.findUnique({
      where: { id },
      include: { business: { select: { ownerId: true } } },
    });

    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'Campaign not found.');
    }

    const admin = isAdminRole(req.user!.roles);
    if (!admin && existing.business.ownerId !== req.user!.id) {
      throw new ApiError(403, 'FORBIDDEN', 'You can only delete your own campaigns.');
    }

    await prisma.campaign.delete({ where: { id } });

    await writeAuditLog({
      actorId: req.user!.id,
      action: 'CAMPAIGN_DELETED',
      entityType: 'Campaign',
      entityId: id,
      metadata: { name: existing.name },
      ipAddress: req.ip ?? null,
    });

    res.json({ status: 'deleted', id });
  } catch (err) {
    next(err);
  }
});
