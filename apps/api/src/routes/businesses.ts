import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { writeAuditLog } from '../lib/audit.js';
import { prisma } from '../lib/prisma.js';
import { isAdminRole, requireAuth } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';

export const businessesRouter = Router();

const createBusinessSchema = z.object({
  name: z.string().trim().min(2).max(120),
  categoryId: z.string().trim().min(1).optional().nullable(),
  area: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(80).default('Tirupati'),
  address: z.string().trim().max(300).optional().nullable(),
  contactPhone: z.string().trim().max(20).optional().nullable(),
  isDisplayPartner: z.boolean().optional().default(false),
  ownerId: z.string().trim().optional(),
});

const updateBusinessSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  categoryId: z.string().trim().min(1).nullable().optional(),
  area: z.string().trim().min(2).max(120).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  address: z.string().trim().max(300).nullable().optional(),
  contactPhone: z.string().trim().max(20).nullable().optional(),
  isDisplayPartner: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

businessesRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const admin = isAdminRole(req.user!.roles);
    const mineOnly = req.query.scope === 'mine';
    const area = typeof req.query.area === 'string' ? req.query.area.trim() : '';
    const categoryId =
      typeof req.query.categoryId === 'string' ? req.query.categoryId.trim() : '';

    const businesses = await prisma.business.findMany({
      where: {
        ...(!admin || mineOnly ? { ownerId: req.user!.id } : {}),
        ...(area ? { area: { contains: area, mode: 'insensitive' } } : {}),
        ...(categoryId ? { categoryId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        owner: { select: { id: true, fullName: true, email: true, phone: true } },
      },
    });

    res.json({ businesses });
  } catch (err) {
    next(err);
  }
});

businessesRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const data = createBusinessSchema.parse(req.body);
    const admin = isAdminRole(req.user!.roles);
    const ownerId = admin && data.ownerId ? data.ownerId : req.user!.id;

    const business = await prisma.business.create({
      data: {
        ownerId,
        name: data.name,
        categoryId: data.categoryId ?? null,
        area: data.area,
        city: data.city,
        address: data.address ?? null,
        contactPhone: data.contactPhone ?? null,
        isDisplayPartner: data.isDisplayPartner,
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        owner: { select: { id: true, fullName: true, email: true, phone: true } },
      },
    });

    // If marked as display partner, ensure owner carries DISPLAY_PARTNER role
    if (data.isDisplayPartner) {
      const owner = await prisma.user.findUnique({
        where: { id: ownerId },
        select: { roles: true },
      });
      if (owner && !owner.roles.includes(UserRole.DISPLAY_PARTNER)) {
        await prisma.user.update({
          where: { id: ownerId },
          data: { roles: [...owner.roles, UserRole.DISPLAY_PARTNER] },
        });
      }
    }

    await writeAuditLog({
      actorId: req.user!.id,
      action: 'BUSINESS_CREATED',
      entityType: 'Business',
      entityId: business.id,
      metadata: { name: business.name, area: business.area, isDisplayPartner: business.isDisplayPartner },
      ipAddress: req.ip ?? null,
    });

    res.status(201).json({ business });
  } catch (err) {
    next(err);
  }
});

businessesRouter.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.business.findUnique({ where: { id } });
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'Business not found.');
    }

    const admin = isAdminRole(req.user!.roles);
    if (!admin && existing.ownerId !== req.user!.id) {
      throw new ApiError(403, 'FORBIDDEN', 'You can only update your own businesses.');
    }

    const data = updateBusinessSchema.parse(req.body);
    const business = await prisma.business.update({
      where: { id },
      data,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        owner: { select: { id: true, fullName: true, email: true, phone: true } },
      },
    });

    await writeAuditLog({
      actorId: req.user!.id,
      action: 'BUSINESS_UPDATED',
      entityType: 'Business',
      entityId: business.id,
      metadata: data,
      ipAddress: req.ip ?? null,
    });

    res.json({ business });
  } catch (err) {
    next(err);
  }
});

businessesRouter.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.business.findUnique({ where: { id } });
    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'Business not found.');
    }

    const admin = isAdminRole(req.user!.roles);
    if (!admin && existing.ownerId !== req.user!.id) {
      throw new ApiError(403, 'FORBIDDEN', 'You can only remove your own businesses.');
    }

    await prisma.business.delete({ where: { id } });

    await writeAuditLog({
      actorId: req.user!.id,
      action: 'BUSINESS_DELETED',
      entityType: 'Business',
      entityId: id,
      metadata: { name: existing.name },
      ipAddress: req.ip ?? null,
    });

    res.json({ status: 'deleted', id });
  } catch (err) {
    next(err);
  }
});
