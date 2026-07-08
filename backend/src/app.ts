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
import { TasteRepository } from './repositories/taste.repository.js';
import { PiDjBrain } from './services/dj-brain.service.js';
import { MimoDjBrainProvider } from './services/mimo-dj.provider.js';
import { MimoTasteProvider } from './services/mimo-taste.provider.js';
import { MimoTtsProvider } from './services/mimo-tts.provider.js';
import { MoreAiTtsProvider } from './services/moreai-tts.provider.js';
import { createTasteRefreshJob, SchedulerService } from './services/scheduler.service.js';
import { TasteService } from './services/taste.service.js';
import { TtsService } from './services/tts.service.js';
import type { DjBrain } from './types/dj.js';
import type { TasteDistiller } from './services/taste.service.js';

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

  const tts = createTtsService(config);
  const brain = createDjBrain(config);
  const tasteDistiller = createTasteDistiller(config);
  const tasteRepository = new TasteRepository(fastify.prisma);
  const tasteService = new TasteService({}, tasteRepository, { distiller: tasteDistiller });

  // Register music CLI and radio DJ routes
  await fastify.register(musicRoutes, { prefix: '/api/music' });
  await fastify.register(radioRoutes, { prefix: '/api/radio', brain, tts });
  await fastify.register(tasteRoutes, {
    prefix: '/api/taste',
    tasteRepository,
    distiller: tasteDistiller,
  });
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
      refreshTasteProfiles: createTasteRefreshJob(tasteRepository, tasteService),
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

function createDjBrain(config: ReturnType<typeof loadEnv>): DjBrain {
  if (config.deepseek.apiKey) {
    return new PiDjBrain({
      primary: new MimoDjBrainProvider({
        apiKey: config.deepseek.apiKey,
        apiBase: config.deepseek.apiBase,
        model: config.deepseek.llmModel,
      }),
    });
  }

  if (config.mimo.apiKey && config.mimo.apiBase) {
    return new PiDjBrain({
      primary: new MimoDjBrainProvider({
        apiKey: config.mimo.apiKey,
        apiBase: config.mimo.apiBase,
        model: config.mimo.llmModel,
      }),
    });
  }

  return new PiDjBrain();
}

function createTtsService(config: ReturnType<typeof loadEnv>): TtsService {
  if (config.moreaiTts.apiKey) {
    return new TtsService({
      provider: new MoreAiTtsProvider({
        apiKey: config.moreaiTts.apiKey,
        apiBase: config.moreaiTts.apiBase,
        model: config.moreaiTts.model,
        voice: config.moreaiTts.voice,
      }),
      timeoutMs: config.moreaiTts.timeoutMs,
    });
  }

  if (config.mimo.apiKey && config.mimo.apiBase) {
    return new TtsService({
      provider: new MimoTtsProvider({
        apiKey: config.mimo.apiKey,
        apiBase: config.mimo.apiBase,
        model: config.mimo.ttsModel,
        voice: config.mimo.ttsVoice,
      }),
    });
  }

  return new TtsService();
}

function createTasteDistiller(config: ReturnType<typeof loadEnv>): TasteDistiller | undefined {
  if (config.deepseek.apiKey) {
    return new MimoTasteProvider({
      apiKey: config.deepseek.apiKey,
      apiBase: config.deepseek.apiBase,
      model: config.deepseek.llmModel,
    });
  }

  if (config.mimo.apiKey && config.mimo.apiBase) {
    return new MimoTasteProvider({
      apiKey: config.mimo.apiKey,
      apiBase: config.mimo.apiBase,
      model: config.mimo.llmModel,
    });
  }

  return undefined;
}
