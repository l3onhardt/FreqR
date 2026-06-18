/**
 * Prisma Fastify Plugin
 *
 * Decorates Fastify instance with PrismaClient for database operations.
 * Handles connection lifecycle (connect on app ready, disconnect on close).
 */

import { FastifyPluginAsync } from 'fastify';
import fastifyPlugin from 'fastify-plugin';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { loadEnv } from '../config/env.js';

// Extend Fastify instance type to include prisma decorator
declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
  }
}

const prismaPlugin: FastifyPluginAsync = async (fastify) => {
  // Load and validate environment variables
  const config = loadEnv();

  // Create PostgreSQL connection pool
  const pool = new pg.Pool({
    connectionString: config.database.url,
  });

  // Create Prisma adapter
  const adapter = new PrismaPg(pool);

  // Initialize Prisma Client with adapter
  const prisma = new PrismaClient({
    adapter,
    log:
      fastify.log.level === 'debug'
        ? ['query', 'info', 'warn', 'error']
        : ['warn', 'error'],
  });

  // Connect to database
  await prisma.$connect();
  fastify.log.info('Prisma connected to database');

  // Decorate Fastify instance with prisma client
  fastify.decorate('prisma', prisma);

  // Gracefully disconnect on application close
  fastify.addHook('onClose', async (instance) => {
    await instance.prisma.$disconnect();
    await pool.end();
    instance.log.info('Prisma disconnected from database');
  });
};

export default fastifyPlugin(prismaPlugin, {
  name: 'prisma',
});
