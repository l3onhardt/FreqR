import type { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { RadioRepository } from '../repositories/radio.repository.js';
import { FallbackDjBrain } from '../services/dj-brain.service.js';
import { MusicSkillService } from '../services/music-skill.service.js';
import { NcmCliService } from '../services/ncm-cli.service.js';
import { RadioSessionService } from '../services/radio-session.service.js';
import { createRadioMessageHandler } from '../realtime/radio.gateway.js';
import type { RadioAction, RadioMode, ServerRadioEvent } from '../types/radio.js';

interface RadioRoutesOptions extends FastifyPluginOptions {
  sessionService?: RadioSessionService;
}

interface CreateSessionBody {
  userId: string;
  mode?: RadioMode;
  mood?: string;
}

interface UserRequestBody {
  userId: string;
  text: string;
}

interface ActionBody {
  userId: string;
  action: RadioAction;
}

interface ProgressBody {
  playing: boolean;
  progress: number;
  volume: number;
  timestamp?: number;
}

const createSessionSchema = {
  body: {
    type: 'object',
    required: ['userId'],
    additionalProperties: false,
    properties: {
      userId: { type: 'string', minLength: 1 },
      mode: { type: 'string', enum: ['daily', 'request', 'autopilot'] },
      mood: { type: 'string', minLength: 1 },
    },
  },
};

const userRequestSchema = {
  body: {
    type: 'object',
    required: ['userId', 'text'],
    additionalProperties: false,
    properties: {
      userId: { type: 'string', minLength: 1 },
      text: { type: 'string', minLength: 1 },
    },
  },
};

const actionSchema = {
  body: {
    type: 'object',
    required: ['userId', 'action'],
    additionalProperties: false,
    properties: {
      userId: { type: 'string', minLength: 1 },
      action: {
        type: 'string',
        enum: ['random', 'skip', 'quiet', 'favorite', 'pause', 'resume'],
      },
    },
  },
};

const progressSchema = {
  body: {
    type: 'object',
    required: ['playing', 'progress', 'volume'],
    additionalProperties: false,
    properties: {
      playing: { type: 'boolean' },
      progress: { type: 'number', minimum: 0, maximum: 1 },
      volume: { type: 'number', minimum: 0 },
      timestamp: { type: 'number' },
    },
  },
};

const realtimeHandlerFailed: ServerRadioEvent = {
  type: 'error',
  code: 'realtime_handler_failed',
  message: 'Realtime handler failed',
  recoverable: true,
};

export default async function radioRoutes(fastify: FastifyInstance, options: RadioRoutesOptions) {
  const sessionService =
    options.sessionService ??
    new RadioSessionService(
      new RadioRepository(fastify.prisma),
      new MusicSkillService(new NcmCliService()),
      new FallbackDjBrain()
    );

  fastify.get<{ Params: { sessionId: string } }>(
    '/live/:sessionId',
    { websocket: true },
    (socket, request) => {
      const userId = 'anonymous-dev-user';
      const handler = createRadioMessageHandler(sessionService, {
        sessionId: request.params.sessionId,
        userId,
        send: (event) => socket.send(JSON.stringify(event)),
      });

      const send = (event: ServerRadioEvent) => socket.send(JSON.stringify(event));

      socket.on('message', async (message: { toString(): string }) => {
        try {
          await handler(message.toString());
        } catch {
          try {
            send(realtimeHandlerFailed);
          } catch {
            // Nothing else can be reported to this socket; keep the message handler contained.
          }
        }
      });
    }
  );

  fastify.post<{ Body: CreateSessionBody }>(
    '/sessions',
    { schema: createSessionSchema },
    async (request, reply) => {
      const result = await sessionService.createOrResume({
        userId: request.body.userId,
        mode: request.body.mode ?? 'daily',
        mood: request.body.mood,
      });

      return reply.send(result);
    }
  );

  fastify.get<{ Params: { id: string } }>('/sessions/:id', async (request, reply) => {
    const session = await sessionService.getSnapshot(request.params.id);
    if (!session) {
      return reply.code(404).send({ error: 'Not Found', message: 'Session not found' });
    }

    return reply.send({ session });
  });

  fastify.post<{ Params: { id: string }; Body: UserRequestBody }>(
    '/sessions/:id/request',
    { schema: userRequestSchema },
    async (request, reply) => {
      const result = await sessionService.handleUserRequest(
        request.params.id,
        request.body.userId,
        request.body.text
      );

      return reply.send(result);
    }
  );

  fastify.post<{ Params: { id: string }; Body: ActionBody }>(
    '/sessions/:id/actions',
    { schema: actionSchema },
    async (request, reply) => {
      const result = await sessionService.handleAction(request.params.id, request.body.userId, {
        type: 'quick_action',
        action: request.body.action,
        timestamp: Date.now(),
      });

      return reply.send(result);
    }
  );

  fastify.post<{ Params: { id: string }; Body: ProgressBody }>(
    '/sessions/:id/progress',
    { schema: progressSchema },
    async (request, reply) => {
      const result = await sessionService.handleProgress(request.params.id, {
        type: 'playback_status',
        playing: request.body.playing,
        progress: request.body.progress,
        volume: request.body.volume,
        timestamp: request.body.timestamp ?? Date.now(),
      });

      return reply.send(result);
    }
  );
}
