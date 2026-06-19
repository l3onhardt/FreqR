import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { NcmCliService } from '../services/ncm-cli.service.js';
import type { NcmMusicPort } from '../services/radio-dj.service.js';

interface MusicRoutesOptions extends FastifyPluginOptions {
  music?: NcmMusicPort;
}

export default async function musicRoutes(fastify: FastifyInstance, options: MusicRoutesOptions) {
  const music = options.music ?? new NcmCliService();

  fastify.get('/status', async (_request, reply) => {
    const status = await music.getStatus();

    return reply.send({ status });
  });
}
