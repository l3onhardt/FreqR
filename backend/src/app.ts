/**
 * Fastify Application Factory
 *
 * Creates and configures the Fastify application instance.
 * Registers plugins (CORS, Prisma, JWT) and defines routes.
 */

import Fastify, { FastifyInstance } from 'fastify';
import fastifyCors from '@fastify/cors';
import prismaPlugin from './plugins/prisma.js';
import redisPlugin from './plugins/redis.js';
import jwtPlugin from './plugins/jwt.js';
import websocketPlugin from './plugins/websocket.js';
import authRoutes from './routes/auth.js';
import musicRoutes from './routes/music.js';
import opsRoutes from './routes/ops.js';
import radioRoutes from './routes/radio.js';
import tasteRoutes from './routes/taste.js';
import { loadEnv } from './config/env.js';
import { SchedulerService } from './services/scheduler.service.js';

/**
 * Builds and configures the Fastify application
 * @returns {Promise<FastifyInstance>} Configured Fastify instance
 */
export async function buildApp(): Promise<FastifyInstance> {
  const config = loadEnv();

  // Initialize Fastify with logging
  const fastify = Fastify({
    logger: {
      level: config.server.nodeEnv === 'production' ? 'info' : 'debug',
      transport:
        config.server.nodeEnv === 'development'
          ? {
              target: 'pino-pretty',
              options: {
                translateTime: 'HH:MM:ss Z',
                ignore: 'pid,hostname',
              },
            }
          : undefined,
    },
  });

  // Register CORS plugin
  await fastify.register(fastifyCors, {
    origin: config.server.nodeEnv === 'production' ? false : true, // Configure in production
    credentials: true, // Allow cookies
  });

  // Register Prisma plugin for database access
  await fastify.register(prismaPlugin);

  // Register Redis plugin for shared locks and degraded cache features
  await fastify.register(redisPlugin);

  // Register JWT plugin for authentication
  await fastify.register(jwtPlugin);

  // Register WebSocket support before routes
  await fastify.register(websocketPlugin);

  // Register authentication routes
  await fastify.register(authRoutes, { prefix: '/api/auth' });

  // Register music CLI and radio DJ routes
  await fastify.register(musicRoutes, { prefix: '/api/music' });
  await fastify.register(radioRoutes, { prefix: '/api/radio' });
  await fastify.register(tasteRoutes, { prefix: '/api/taste' });
  await fastify.register(opsRoutes, { prefix: '/api/ops' });

  const scheduler = new SchedulerService(
    {
      withLock: async (_key, fn) => fn(),
    },
    {
      cleanupSessions: async () => {
        const cutoff = new Date(Date.now() - 30 * 60 * 1000);
        await fastify.prisma.radioSession.updateMany({
          where: {
            status: { not: 'ended' },
            lastActiveAt: { lt: cutoff },
          },
          data: {
            status: 'ended',
            endedAt: new Date(),
          },
        });
      },
      refreshTasteProfiles: async () => undefined,
    },
    { logger: fastify.log }
  );

  if (config.server.nodeEnv !== 'test') {
    scheduler.start();
    fastify.addHook('onClose', async () => {
      scheduler.stop();
    });
  }

  // Health check endpoint (no /api prefix as per spec)
  fastify.get('/health', async () => {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      environment: config.server.nodeEnv,
    };
  });

  fastify.log.info('Fastify application configured');

  return fastify;
}
