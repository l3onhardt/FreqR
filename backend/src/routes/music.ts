import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { NcmCliSetupError, NcmCliService, NcmCliUnavailableError } from '../services/ncm-cli.service.js';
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

  fastify.get('/capabilities', async (_request, reply) => {
    if (!music.getCapabilities) {
      return reply.code(503).send({
        capabilities: [],
        status: 'unavailable',
        message: 'ncm-cli capabilities unavailable',
      });
    }

    try {
      const capabilities = await music.getCapabilities();

      return reply.send({ capabilities });
    } catch (error) {
      if (error instanceof NcmCliSetupError || error instanceof NcmCliUnavailableError) {
        return reply.code(503).send({
          capabilities: [],
          status: 'setup_required',
          message: sanitizeMusicErrorMessage(error.message),
        });
      }

      throw error;
    }
  });
}

function sanitizeMusicErrorMessage(message: string): string {
  if (containsSecretLikeContent(message)) {
    return 'ncm-cli capabilities unavailable';
  }

  return message;
}

function containsSecretLikeContent(message: string): boolean {
  return [
    /stdout/i,
    /stderr/i,
    /\bapp[-_ ]?ids?\b/i,
    /\bprivate[-_ ]?key\b/i,
    /\btoken\b/i,
    /\bcookie\b/i,
    /\bsecret\b/i,
    /\bpassword\b/i,
    /\b(rediss?|postgres(?:ql)?|mysql|mongodb):\/\/\S+/i,
  ].some((pattern) => pattern.test(message));
}
