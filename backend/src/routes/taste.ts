import type { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { TasteRepository } from '../repositories/taste.repository.js';
import {
  TasteService,
  type TasteDistiller,
  type TasteRepositoryPort,
} from '../services/taste.service.js';

interface TasteRoutesOptions extends FastifyPluginOptions {
  tasteService?: TasteService;
  distiller?: TasteDistiller;
  tasteRepository?: TasteRepositoryPort & {
    getProfile?(userId: string): Promise<unknown | null>;
  };
}

const userBodySchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    maxProperties: 0,
    properties: {},
  },
};

const userQuerySchema = {
  querystring: {
    type: 'object',
    additionalProperties: false,
    maxProperties: 0,
    properties: {},
  },
};

export default async function tasteRoutes(fastify: FastifyInstance, options: TasteRoutesOptions) {
  const repo = options.tasteRepository ?? new TasteRepository(fastify.prisma);
  const service = options.tasteService ?? new TasteService({}, repo, { distiller: options.distiller });

  fastify.post('/distill', { schema: userBodySchema, onRequest: [fastify.authenticate] }, async (request, reply) => {
    const profile = await service.distill(request.user.sub);

    return reply.send({ profile });
  });

  fastify.get(
    '/profile',
    { schema: userQuerySchema, onRequest: [fastify.authenticate] },
    async (request, reply) => {
      if (!repo.getProfile) {
        return reply.code(404).send({ error: 'Not Found', message: 'Taste profile not found' });
      }

      const profile = await repo.getProfile(request.user.sub);
      if (!profile) {
        return reply.code(404).send({ error: 'Not Found', message: 'Taste profile not found' });
      }

      return reply.send({ profile });
    }
  );
}
