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
    // Runs the compiled seed: the generated client uses ESM-style `./x.js`
    // specifiers that only resolve once TypeScript has emitted real .js files.
    seed: 'node dist/infrastructure/persistence/prisma/seed',
  },
  datasource: {
    url: process.env.DATABASE_URL ?? '',
  },
});
