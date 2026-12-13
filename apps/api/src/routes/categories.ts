import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { writeAuditLog } from '../lib/audit.js';
import { prisma } from '../lib/prisma.js';
import { isAdminRole, requireAuth, requireRole } from '../middleware/auth.js';

export const categoriesRouter = Router();

const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional(),
});

const updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).nullable().optional(),
  isActive: z.boolean().optional(),
});

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

categoriesRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const includeInactive =
      req.query.includeInactive === 'true' && isAdminRole(req.user!.roles);

    const categories = await prisma.category.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: { businesses: true },
        },
      },
    });

    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

categoriesRouter.post(
  '/',
  requireAuth,
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const data = createCategorySchema.parse(req.body);
      const slug = toSlug(data.name);

      const category = await prisma.category.create({
        data: {
          name: data.name,
          slug,
          description: data.description ?? null,
        },
        include: {
          _count: { select: { businesses: true } },
        },
      });

      await writeAuditLog({
        actorId: req.user!.id,
        action: 'CATEGORY_CREATED',
        entityType: 'Category',
        entityId: category.id,
        metadata: { name: category.name },
        ipAddress: req.ip ?? null,
      });

      res.status(201).json({ category });
    } catch (err) {
      next(err);
    }
  }
);

categoriesRouter.patch(
  '/:id',
  requireAuth,
  requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const data = updateCategorySchema.parse(req.body);

      const category = await prisma.category.update({
        where: { id },
        data: {
          ...(data.name !== undefined ? { name: data.name, slug: toSlug(data.name) } : {}),
          ...(data.description !== undefined ? { description: data.description } : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        },
        include: {
          _count: { select: { businesses: true } },
        },
      });

      await writeAuditLog({
        actorId: req.user!.id,
        action: 'CATEGORY_UPDATED',
        entityType: 'Category',
        entityId: category.id,
        metadata: data,
        ipAddress: req.ip ?? null,
      });

      res.json({ category });
    } catch (err) {
      next(err);
    }
  }
);
