import type { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { TasteRepository } from '../repositories/taste.repository.js';
import { TasteService, type TasteRepositoryPort } from '../services/taste.service.js';

interface TasteRoutesOptions extends FastifyPluginOptions {
  tasteService?: TasteService;
  tasteRepository?: TasteRepositoryPort & {
    getProfile?(userId: string): Promise<unknown | null>;
  };
}

interface UserBody {
  userId: string;
}

interface UserQuery {
  userId: string;
}

const userBodySchema = {
  body: {
    type: 'object',
    required: ['userId'],
    additionalProperties: false,
    properties: {
      userId: { type: 'string', minLength: 1 },
    },
  },
};

const userQuerySchema = {
  querystring: {
    type: 'object',
    required: ['userId'],
    additionalProperties: false,
    properties: {
      userId: { type: 'string', minLength: 1 },
    },
  },
};

export default async function tasteRoutes(fastify: FastifyInstance, options: TasteRoutesOptions) {
  const repo = options.tasteRepository ?? new TasteRepository(fastify.prisma);
  const service = options.tasteService ?? new TasteService({}, repo);

  fastify.post<{ Body: UserBody }>('/distill', { schema: userBodySchema }, async (request, reply) => {
    const profile = await service.distill(request.body.userId);

    return reply.send({ profile });
  });

  fastify.get<{ Querystring: UserQuery }>(
    '/profile',
    { schema: userQuerySchema },
    async (request, reply) => {
      if (!repo.getProfile) {
        return reply.code(404).send({ error: 'Not Found', message: 'Taste profile not found' });
      }

      const profile = await repo.getProfile(request.query.userId);
      if (!profile) {
        return reply.code(404).send({ error: 'Not Found', message: 'Taste profile not found' });
      }

      return reply.send({ profile });
    }
  );
}
