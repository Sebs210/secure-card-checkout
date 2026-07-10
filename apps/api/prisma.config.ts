import 'dotenv/config';
import { defineConfig } from 'prisma/config';

/**
 * Used by the Prisma CLI (migrate, studio, db seed) only. The application
 * itself opens its connection through the pg driver adapter in PrismaService.
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'ts-node prisma/seed.ts',
  },
  datasource: {
    url: process.env.DATABASE_URL ?? '',
  },
});
