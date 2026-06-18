/**
 * Prisma Configuration
 *
 * For Prisma 7+ which uses prisma.config.ts for datasource URL.
 * Loads environment variables from .env file using dotenv for CLI commands.
 */

import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// Load .env file for Prisma CLI commands (generate, migrate, etc.)
config();

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
