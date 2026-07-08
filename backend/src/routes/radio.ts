import type { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { InMemoryRadioRepository } from '../repositories/in-memory-radio.repository.js';
import { RadioRepository } from '../repositories/radio.repository.js';
import { PiDjBrain } from '../services/dj-brain.service.js';
import { MusicSkillService } from '../services/music-skill.service.js';
import { NcmCliService } from '../services/ncm-cli.service.js';
import { RadioSessionService } from '../services/radio-session.service.js';
import type { TtsService } from '../services/tts.service.js';
import { createRadioMessageHandler, startPlaybackPolling } from '../realtime/radio.gateway.js';
import type { DjBrain } from '../types/dj.js';
import type { RadioAction, RadioMode, ServerRadioEvent } from '../types/radio.js';

interface RadioRoutesOptions extends FastifyPluginOptions {
  sessionService?: RadioSessionService;
  brain?: DjBrain;
  tts?: TtsService;
}

interface CreateSessionBody {
  mode?: RadioMode;
  mood?: string;
}

interface UserRequestBody {
  text: string;
}

interface ActionBody {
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
    additionalProperties: false,
    properties: {
      mode: { type: 'string', enum: ['daily', 'request', 'autopilot'] },
      mood: { type: 'string', minLength: 1 },
    },
  },
};

const userRequestSchema = {
  body: {
    type: 'object',
    required: ['text'],
    additionalProperties: false,
    properties: {
      text: { type: 'string', minLength: 1 },
    },
  },
};

const actionSchema = {
  body: {
    type: 'object',
    required: ['action'],
    additionalProperties: false,
    properties: {
      action: {
        type: 'string',
        enum: [
          'random',
          'skip',
          'quiet',
          'favorite',
          'pause',
          'resume',
          'previous',
          'volume_up',
          'volume_down',
        ],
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
      process.env.AUTH_BYPASS === 'true'
        ? new InMemoryRadioRepository()
        : new RadioRepository(fastify.prisma),
      new MusicSkillService(new NcmCliService()),
      options.brain ?? new PiDjBrain(),
      options.tts
    );

  fastify.get<{ Params: { sessionId: string } }>(
    '/live/:sessionId',
    { websocket: true, onRequest: [fastify.authenticate] },
    (socket, request) => {
      const userId = request.user.sub;
      const context: {
        sessionId: string;
        userId: string;
        send(event: ServerRadioEvent): void;
      } = {
        sessionId: request.params.sessionId,
        userId,
        send: (event) => socket.send(JSON.stringify(event)),
      };
      const handler = createRadioMessageHandler(sessionService, context);
      const stopPlaybackPolling = startPlaybackPolling(sessionService, context);
      const send = context.send;

      socket.on('close', stopPlaybackPolling);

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
    { schema: createSessionSchema, onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const result = await sessionService.createOrResume({
        userId: request.user.sub,
        mode: request.body.mode ?? 'daily',
        mood: request.body.mood,
      });

      return reply.send(result);
    }
  );

  fastify.get<{ Params: { id: string } }>(
    '/sessions/:id',
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const session = await sessionService.getSnapshot(request.params.id);
      if (!session || session.userId !== request.user.sub) {
        return reply.code(404).send({ error: 'Not Found', message: 'Session not found' });
      }

      return reply.send({ session });
    }
  );

  fastify.post<{ Params: { id: string }; Body: UserRequestBody }>(
    '/sessions/:id/request',
    { schema: userRequestSchema, onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const owned = await ensureSessionOwner(sessionService, request.params.id, request.user.sub, reply);
      if (!owned) return;

      const result = await sessionService.handleUserRequest(
        request.params.id,
        request.user.sub,
        request.body.text
      );

      return reply.send(result);
    }
  );

  fastify.post<{ Params: { id: string }; Body: ActionBody }>(
    '/sessions/:id/actions',
    { schema: actionSchema, onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const owned = await ensureSessionOwner(sessionService, request.params.id, request.user.sub, reply);
      if (!owned) return;

      const result = await sessionService.handleAction(request.params.id, request.user.sub, {
        type: 'quick_action',
        action: request.body.action,
        timestamp: Date.now(),
      });

      return reply.send(result);
    }
  );

  fastify.post<{ Params: { id: string }; Body: ProgressBody }>(
    '/sessions/:id/progress',
    { schema: progressSchema, onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const owned = await ensureSessionOwner(sessionService, request.params.id, request.user.sub, reply);
      if (!owned) return;

      const result = await sessionService.handleProgress(request.params.id, request.user.sub, {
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

async function ensureSessionOwner(
  sessionService: RadioSessionService,
  sessionId: string,
  userId: string,
  reply: { code(statusCode: number): { send(payload: unknown): unknown } }
) {
  const session = await sessionService.getSnapshot(sessionId);
  if (!session || session.userId !== userId) {
    reply.code(404).send({ error: 'Not Found', message: 'Session not found' });
    return false;
  }

  return true;
}
