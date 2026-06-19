import type { FastifyPluginAsync } from 'fastify';
import fastifyPlugin from 'fastify-plugin';
import Redis from 'ioredis';
import { loadEnv } from '../config/env.js';

declare module 'fastify' {
  interface FastifyInstance {
    redis: Redis;
  }
}

const redisPlugin: FastifyPluginAsync = async (fastify) => {
  const config = loadEnv();
  const redis = new Redis(config.redis.url, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
  });

  redis.on('error', (error) => {
    fastify.log.warn({ error: sanitizeRedisError(error) }, 'Redis error; degraded mode continues');
  });

  try {
    await redis.connect();
    fastify.log.info('Redis connected');
  } catch (error) {
    fastify.log.warn({ error: sanitizeRedisError(error) }, 'Redis unavailable; degraded mode continues');
  }

  fastify.decorate('redis', redis);

  fastify.addHook('onClose', async () => {
    redis.disconnect();
  });
};

function sanitizeRedisError(error: unknown): { name: string; message: string } {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: redactSecretLikeContent(error.message),
    };
  }

  return {
    name: 'RedisError',
    message: 'Redis operation failed',
  };
}

function redactSecretLikeContent(message: string): string {
  return message
    .replace(/\bredis(?:s)?:\/\/\S+/gi, '[redacted]')
    .replace(/\b(password|passwd|pwd|token|secret|private[-_ ]?key)(=|:)\S+/gi, '$1$2[redacted]');
}

export default fastifyPlugin(redisPlugin, {
  name: 'redis',
});
