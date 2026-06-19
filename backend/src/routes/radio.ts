import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { NcmCliService } from '../services/ncm-cli.service.js';
import { RadioDjService, type NcmMusicPort } from '../services/radio-dj.service.js';

interface RadioRoutesOptions extends FastifyPluginOptions {
  music?: NcmMusicPort;
}

interface StartRadioBody {
  userId: string;
  mood?: string;
  userRequest?: string;
  source?: 'daily' | 'request';
}

const startRadioSchema = {
  body: {
    type: 'object',
    required: ['userId'],
    properties: {
      userId: { type: 'string', minLength: 1 },
      mood: { type: 'string', minLength: 1 },
      userRequest: { type: 'string', minLength: 1 },
      source: { type: 'string', enum: ['daily', 'request'] },
    },
  },
};

export default async function radioRoutes(fastify: FastifyInstance, options: RadioRoutesOptions) {
  const music = options.music ?? new NcmCliService();
  const radio = new RadioDjService({ music });

  fastify.post<{ Body: StartRadioBody }>(
    '/start',
    { schema: startRadioSchema },
    async (request, reply) => {
      const session = await radio.startSession({
        userId: request.body.userId,
        mood: request.body.mood,
        userRequest: request.body.userRequest,
        source: request.body.source ?? (request.body.userRequest ? 'request' : 'daily'),
      });

      return reply.send({ session });
    }
  );
}
