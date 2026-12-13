import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { PrismaClient, UserRole } from '@prisma/client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const prisma = new PrismaClient();

const DEFAULT_CATEGORIES = [
  {
    name: 'Retail & Shopping',
    slug: 'retail-shopping',
    description: 'Stores, showrooms, apparel, electronics, and local retail outlets.',
  },
  {
    name: 'Restaurants & Hospitality',
    slug: 'restaurants-hospitality',
    description: 'Restaurants, cafes, hotels, bakeries, and catering services.',
  },
  {
    name: 'Education & Training',
    slug: 'education-training',
    description: 'Schools, colleges, coaching institutes, and skill development centers.',
  },
  {
    name: 'Healthcare & Wellness',
    slug: 'healthcare-wellness',
    description: 'Clinics, hospitals, diagnostics, pharmacies, gyms, and wellness centers.',
  },
  {
    name: 'Professional Services',
    slug: 'professional-services',
    description: 'CA firms, legal, consulting, financial, IT, and agency services.',
  },
  {
    name: 'Real Estate',
    slug: 'real-estate',
    description: 'Builders, developers, property consultants, and interior designers.',
  },
  {
    name: 'Events & Entertainment',
    slug: 'events-entertainment',
    description: 'Conventions, JCI events, venues, media, and entertainment.',
  },
  {
    name: 'Products & Services',
    slug: 'products-services',
    description: 'General consumer products, B2B suppliers, and local services.',
  },
];

async function main() {
  console.log('Seeding JCI Cast database...');

  // 1. Seed default categories
  for (const cat of DEFAULT_CATEGORIES) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        description: cat.description,
      },
      create: cat,
    });
  }
  console.log(`Seeded ${DEFAULT_CATEGORIES.length} advertisement categories.`);

  // 2. Seed initial Super Admin if configured
  const adminEmail = (
    process.env.SEED_ADMIN_EMAIL ?? 'admin@jcitirupatiinnovations.com'
  )
    .trim()
    .toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe@123';
  const adminName = process.env.SEED_ADMIN_NAME ?? 'JCI Super Admin';

  const existingAdmin = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await prisma.user.create({
      data: {
        email: adminEmail,
        fullName: adminName,
        passwordHash,
        roles: [
          UserRole.SUPER_ADMIN,
          UserRole.ADMIN,
          UserRole.ADVERTISER,
          UserRole.DISPLAY_PARTNER,
        ],
      },
    });
    console.log(`Created initial Super Admin: ${adminEmail}`);
  } else {
    console.log(`Super Admin already exists: ${adminEmail}`);
  }
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
