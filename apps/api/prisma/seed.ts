import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/infrastructure/persistence/prisma/generated/client';

/**
 * Prices are in cents of COP: 4.299.000 cents = 42.990 COP.
 *
 * `imageUrl` names an asset bundled inside the mobile app rather than a remote
 * URL — the catalog must render instantly and offline.
 */
const PRODUCTS = [
  {
    id: 'prod_keyboard',
    sku: 'KBD-001',
    name: 'Mechanical Keyboard',
    description: 'Hot-swappable switches, 75% layout, aluminium frame.',
    imageUrl: 'keyboard',
    priceInCents: 42_990_000,
    stock: 12,
  },
  {
    id: 'prod_headphones',
    sku: 'AUD-002',
    name: 'Noise Cancelling Headphones',
    description: 'Over-ear, 40 h battery, adaptive noise cancelling.',
    imageUrl: 'headphones',
    priceInCents: 68_990_000,
    stock: 8,
  },
  {
    id: 'prod_mouse',
    sku: 'MSE-003',
    name: 'Wireless Ergonomic Mouse',
    description: 'Vertical grip, 8000 DPI sensor, silent clicks.',
    imageUrl: 'mouse',
    priceInCents: 17_990_000,
    stock: 20,
  },
  {
    id: 'prod_monitor',
    sku: 'MON-004',
    name: '27" 4K Monitor',
    description: 'IPS panel, 144 Hz, USB-C power delivery.',
    imageUrl: 'monitor',
    priceInCents: 189_990_000,
    stock: 5,
  },
  {
    id: 'prod_webcam',
    sku: 'CAM-005',
    name: '4K Webcam',
    description: 'Auto framing, dual microphones, privacy shutter.',
    imageUrl: 'webcam',
    priceInCents: 29_990_000,
    stock: 15,
  },
  {
    id: 'prod_dock',
    sku: 'DCK-006',
    name: 'USB-C Docking Station',
    description: '11 ports, 100 W passthrough, dual 4K output.',
    imageUrl: 'dock',
    priceInCents: 34_990_000,
    stock: 0,
  },
];

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required to seed the catalog');
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

  for (const product of PRODUCTS) {
    // Upsert leaves reservedStock alone: re-seeding must not orphan the units
    // held by a payment that is still in flight.
    await prisma.product.upsert({
      where: { id: product.id },
      create: product,
      update: {
        sku: product.sku,
        name: product.name,
        description: product.description,
        imageUrl: product.imageUrl,
        priceInCents: product.priceInCents,
        stock: product.stock,
      },
    });
  }

  console.log(`Seeded ${PRODUCTS.length} products`);
  await prisma.$disconnect();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
