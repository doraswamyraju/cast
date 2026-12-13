import { Router } from 'express';
import { CreativeStatus, UserRole } from '@prisma/client';
import { z } from 'zod';
import { writeAuditLog } from '../lib/audit.js';
import {
  ALLOWED_MEDIA_TYPES,
  computeFileSha256,
  creativeUpload,
  deleteMediaFile,
} from '../lib/media.js';
import { prisma } from '../lib/prisma.js';
import { isAdminRole, requireAuth, requireRole } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';

export const creativesRouter = Router();

const uploadBodySchema = z.object({
  businessId: z.string().trim().min(1, 'Business is required'),
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(120),
  defaultDurationSec: z.coerce.number().int().min(5).max(120).optional().default(15),
});

const reviewSchema = z.object({
  status: z.enum([CreativeStatus.APPROVED, CreativeStatus.REJECTED]),
  rejectionReason: z.string().trim().max(300).optional(),
});

creativesRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const admin = isAdminRole(req.user!.roles);
    const statusParam =
      typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
    const businessId =
      typeof req.query.businessId === 'string' ? req.query.businessId.trim() : '';

    const validStatus = Object.values(CreativeStatus).includes(
      statusParam as CreativeStatus
    )
      ? (statusParam as CreativeStatus)
      : undefined;

    const creatives = await prisma.creative.findMany({
      where: {
        ...(!admin ? { business: { ownerId: req.user!.id } } : {}),
        ...(validStatus ? { status: validStatus } : {}),
        ...(businessId ? { businessId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        business: { select: { id: true, name: true, area: true, ownerId: true } },
        uploadedBy: { select: { id: true, fullName: true, email: true } },
        reviewedBy: { select: { id: true, fullName: true, email: true } },
        _count: { select: { campaigns: true } },
      },
    });

    res.json({ creatives });
  } catch (err) {
    next(err);
  }
});

creativesRouter.post(
  '/',
  requireAuth,
  creativeUpload.single('file'),
  async (req, res, next) => {
    const uploadedFile = req.file;
    try {
      if (!uploadedFile) {
        throw new ApiError(400, 'FILE_REQUIRED', 'Please attach a JPG, PNG, or MP4 file.');
      }

      const data = uploadBodySchema.parse(req.body);
      const admin = isAdminRole(req.user!.roles);

      const business = await prisma.business.findUnique({
        where: { id: data.businessId },
      });
      if (!business) {
        throw new ApiError(404, 'BUSINESS_NOT_FOUND', 'Selected business was not found.');
      }
      if (!admin && business.ownerId !== req.user!.id) {
        throw new ApiError(
          403,
          'FORBIDDEN',
          'You can only upload creatives for your own businesses.'
        );
      }

      const mediaInfo = ALLOWED_MEDIA_TYPES[uploadedFile.mimetype];
      if (!mediaInfo) {
        throw new ApiError(
          400,
          'UNSUPPORTED_MEDIA_TYPE',
          'Only JPG, PNG, and MP4 files are supported.'
        );
      }

      const sha256 = await computeFileSha256(uploadedFile.path);

      const creative = await prisma.creative.create({
        data: {
          businessId: business.id,
          uploadedById: req.user!.id,
          title: data.title,
          type: mediaInfo.creativeType,
          mimeType: uploadedFile.mimetype,
          originalName: uploadedFile.originalname,
          storedFileName: uploadedFile.filename,
          publicUrl: `/media/${uploadedFile.filename}`,
          fileSizeBytes: uploadedFile.size,
          sha256,
          defaultDurationSec: data.defaultDurationSec,
          // Mandatory admin approval before playback
          status: CreativeStatus.PENDING,
        },
        include: {
          business: { select: { id: true, name: true, area: true, ownerId: true } },
          uploadedBy: { select: { id: true, fullName: true, email: true } },
          reviewedBy: { select: { id: true, fullName: true, email: true } },
          _count: { select: { campaigns: true } },
        },
      });

      await writeAuditLog({
        actorId: req.user!.id,
        action: 'CREATIVE_UPLOADED',
        entityType: 'Creative',
        entityId: creative.id,
        metadata: {
          title: creative.title,
          type: creative.type,
          fileSizeBytes: creative.fileSizeBytes,
          businessId: business.id,
        },
        ipAddress: req.ip ?? null,
      });

      res.status(201).json({ creative });
    } catch (err) {
      if (uploadedFile) {
        await deleteMediaFile(uploadedFile.filename);
      }
      next(err);
    }
  }
);

creativesRouter.patch(
  '/:id/review',
  requireAuth,
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const data = reviewSchema.parse(req.body);

      if (data.status === CreativeStatus.REJECTED && !data.rejectionReason) {
        throw new ApiError(
          400,
          'REASON_REQUIRED',
          'Please provide a reason when rejecting a creative.'
        );
      }

      const creative = await prisma.creative.update({
        where: { id },
        data: {
          status: data.status,
          rejectionReason:
            data.status === CreativeStatus.REJECTED ? data.rejectionReason ?? null : null,
          reviewedById: req.user!.id,
          reviewedAt: new Date(),
        },
        include: {
          business: { select: { id: true, name: true, area: true, ownerId: true } },
          uploadedBy: { select: { id: true, fullName: true, email: true } },
          reviewedBy: { select: { id: true, fullName: true, email: true } },
          _count: { select: { campaigns: true } },
        },
      });

      await writeAuditLog({
        actorId: req.user!.id,
        action:
          data.status === CreativeStatus.APPROVED
            ? 'CREATIVE_APPROVED'
            : 'CREATIVE_REJECTED',
        entityType: 'Creative',
        entityId: creative.id,
        metadata: {
          title: creative.title,
          rejectionReason: creative.rejectionReason,
        },
        ipAddress: req.ip ?? null,
      });

      res.json({ creative });
    } catch (err) {
      next(err);
    }
  }
);

creativesRouter.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.creative.findUnique({
      where: { id },
      include: {
        business: { select: { ownerId: true } },
        _count: { select: { campaigns: true } },
      },
    });

    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'Creative not found.');
    }

    const admin = isAdminRole(req.user!.roles);
    if (!admin && existing.business.ownerId !== req.user!.id) {
      throw new ApiError(403, 'FORBIDDEN', 'You can only delete your own creatives.');
    }

    if (existing._count.campaigns > 0) {
      throw new ApiError(
        409,
        'CREATIVE_IN_USE',
        'Remove campaigns linked to this creative before deleting it.'
      );
    }

    await prisma.creative.delete({ where: { id } });
    await deleteMediaFile(existing.storedFileName);

    await writeAuditLog({
      actorId: req.user!.id,
      action: 'CREATIVE_DELETED',
      entityType: 'Creative',
      entityId: id,
      metadata: { title: existing.title },
      ipAddress: req.ip ?? null,
    });

    res.json({ status: 'deleted', id });
  } catch (err) {
    next(err);
  }
});
