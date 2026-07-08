import type { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { NcmCliService } from '../services/ncm-cli.service.js';
import { OpsHealthService } from '../services/ops-health.service.js';

interface OpsRoutesOptions extends FastifyPluginOptions {
  healthService?: OpsHealthService;
}

export default async function opsRoutes(fastify: FastifyInstance, options: OpsRoutesOptions) {
  const healthService = options.healthService ?? createHealthService(fastify);

  fastify.get('/health', async (_request, reply) => {
    return reply.send(await healthService.getHealth());
  });
}

function createHealthService(fastify: FastifyInstance): OpsHealthService {
  return new OpsHealthService({
    database: async () => {
      await fastify.prisma.$queryRawUnsafe('SELECT 1');
      return true;
    },
    redis: async () => {
      await fastify.redis.ping();
      return true;
    },
    cli: async () => new NcmCliService().getStatus(),
    pi: async () =>
      Boolean(process.env.DEEPSEEK_API_KEY || (process.env.MIMO_API_KEY && process.env.MIMO_API_BASE)),
    tts: async () =>
      Boolean(process.env.MOREAI_TTS_API_KEY || (process.env.MIMO_API_KEY && process.env.MIMO_API_BASE)),
  });
}
