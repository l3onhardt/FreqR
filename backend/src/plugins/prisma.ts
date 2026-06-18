/**
 * Prisma Fastify Plugin
 *
 * Decorates Fastify instance with PrismaClient for database operations.
 * Handles connection lifecycle (connect on app ready, disconnect on close).
 */

import { FastifyPluginAsync } from 'fastify';
import fp from 'fastify-plugin';
import { PrismaClient } from '@prisma/client';
import { loadEnv } from '../config/env';

// Extend Fastify instance type to include prisma decorator
declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
  }
}

const prismaPlugin: FastifyPluginAsync = async (fastify) => {
  // Load and validate environment variables
  const config = loadEnv();

  // Initialize Prisma Client with database URL (Prisma 7+ pattern)
  const prisma = new PrismaClient({
    adapter: {
      url: config.database.url,
    },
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
    instance.log.info('Prisma disconnected from database');
  });
};

export default fp(prismaPlugin, {
  name: 'prisma',
});
