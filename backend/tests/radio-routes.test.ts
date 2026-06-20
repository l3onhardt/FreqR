import { describe, expect, it, vi } from 'vitest';
import Fastify from 'fastify';
import { InMemoryRadioRepository } from '../src/repositories/in-memory-radio.repository.js';
import musicRoutes from '../src/routes/music.js';
import radioRoutes from '../src/routes/radio.js';
import { MusicSkillService } from '../src/services/music-skill.service.js';
import { RadioSessionService } from '../src/services/radio-session.service.js';
import type { NcmMusicPort } from '../src/services/radio-dj.service.js';
import type { RadioSessionSnapshot, ServerRadioEvent } from '../src/types/radio.js';

const session: RadioSessionSnapshot = {
  id: 'session-1',
  userId: 'user-1',
  status: 'idle',
  mode: 'daily',
  quiet: false,
  queue: [],
  startedAt: '2026-06-19T00:00:00.000Z',
  lastActiveAt: '2026-06-19T00:00:00.000Z',
};

const events: ServerRadioEvent[] = [{ type: 'session_snapshot', session }];

describe('music and radio routes', () => {
  it('exposes ncm-cli readiness for the frontend', async () => {
    const music: NcmMusicPort = {
      getStatus: vi.fn(async () => ({
        installed: true,
        configured: true,
        loggedIn: true,
        version: '1.2.3',
        message: 'ncm-cli is ready',
      })),
      playSong: vi.fn(),
    };
    const app = Fastify();

    await app.register(musicRoutes, { prefix: '/api/music', music });

    const response = await app.inject({
      method: 'GET',
      url: '/api/music/status',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: {
        installed: true,
        configured: true,
        loggedIn: true,
        version: '1.2.3',
        message: 'ncm-cli is ready',
      },
    });
  });

  it('creates a persistent radio session and returns events only', async () => {
    const sessionService = {
      createOrResume: vi.fn(async () => ({ events })),
    };
    const app = Fastify();

    installTestAuth(app, 'user-1');
    await app.register(radioRoutes, { prefix: '/api/radio', sessionService: sessionService as any });

    const response = await app.inject({
      method: 'POST',
      url: '/api/radio/sessions',
      payload: {
        mode: 'daily',
        mood: 'night',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ events });
    expect(response.json()).not.toHaveRawCliOutput();
    expect(sessionService.createOrResume).toHaveBeenCalledWith({
      userId: 'user-1',
      mode: 'daily',
      mood: 'night',
    });
  });

  it('can create a local test radio session without Prisma', async () => {
    const app = Fastify();
    const repo = new InMemoryRadioRepository();
    const music = new MusicSkillService({
      getStatus: vi.fn(async () => ({
        installed: true,
        configured: false,
        loggedIn: false,
        message: 'ncm-cli needs configuration. Run ncm-cli configure on the host.',
      })),
      searchSongs: vi.fn(),
    });
    const service = new RadioSessionService(repo as any, music as any, {
      decideNext: vi.fn(async () => ({
        kind: 'stay_idle',
        djText: '本地测试模式。',
        quiet: false,
      })),
    } as any);

    installTestAuth(app, 'local-test-user');
    await app.register(radioRoutes, { prefix: '/api/radio', sessionService: service });

    const response = await app.inject({
      method: 'POST',
      url: '/api/radio/sessions',
      payload: {},
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().events[0]).toMatchObject({
      type: 'session_snapshot',
      session: {
        userId: 'local-test-user',
        status: 'idle',
        mode: 'daily',
      },
    });
  });

  it('defaults new sessions to daily mode', async () => {
    const sessionService = {
      createOrResume: vi.fn(async () => ({ events })),
    };
    const app = Fastify();

    installTestAuth(app, 'user-1');
    await app.register(radioRoutes, { prefix: '/api/radio', sessionService: sessionService as any });

    const response = await app.inject({
      method: 'POST',
      url: '/api/radio/sessions',
      payload: {},
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ events });
    expect(response.json()).not.toHaveRawCliOutput();
    expect(sessionService.createOrResume).toHaveBeenCalledWith({
      userId: 'user-1',
      mode: 'daily',
      mood: undefined,
    });
  });

  it('returns a persisted session snapshot', async () => {
    const sessionService = {
      getSnapshot: vi.fn(async () => session),
    };
    const app = Fastify();

    installTestAuth(app, 'user-1');
    await app.register(radioRoutes, { prefix: '/api/radio', sessionService: sessionService as any });

    const response = await app.inject({
      method: 'GET',
      url: '/api/radio/sessions/session-1',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ session });
    expect(response.json()).not.toHaveRawCliOutput();
    expect(sessionService.getSnapshot).toHaveBeenCalledWith('session-1');
  });

  it('returns not found when the session snapshot is missing', async () => {
    const sessionService = {
      getSnapshot: vi.fn(async () => null),
    };
    const app = Fastify();

    installTestAuth(app, 'user-1');
    await app.register(radioRoutes, { prefix: '/api/radio', sessionService: sessionService as any });

    const response = await app.inject({
      method: 'GET',
      url: '/api/radio/sessions/missing-session',
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: 'Not Found', message: 'Session not found' });
    expect(response.json()).not.toHaveRawCliOutput();
  });

  it('returns not found when the session belongs to another user', async () => {
    const sessionService = {
      getSnapshot: vi.fn(async () => ({ ...session, userId: 'other-user' })),
    };
    const app = Fastify();

    installTestAuth(app, 'user-1');
    await app.register(radioRoutes, { prefix: '/api/radio', sessionService: sessionService as any });

    const response = await app.inject({
      method: 'GET',
      url: '/api/radio/sessions/session-1',
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: 'Not Found', message: 'Session not found' });
  });

  it('handles user requests through the session runtime', async () => {
    const requestEvents: ServerRadioEvent[] = [{ type: 'dj_speak', text: '收到。' }];
    const sessionService = {
      getSnapshot: vi.fn(async () => session),
      handleUserRequest: vi.fn(async () => ({ events: requestEvents })),
    };
    const app = Fastify();

    installTestAuth(app, 'user-1');
    await app.register(radioRoutes, { prefix: '/api/radio', sessionService: sessionService as any });

    const response = await app.inject({
      method: 'POST',
      url: '/api/radio/sessions/session-1/request',
      payload: {
        text: '放点 Pink Floyd',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ events: requestEvents });
    expect(response.json()).not.toHaveRawCliOutput();
    expect(sessionService.handleUserRequest).toHaveBeenCalledWith(
      'session-1',
      'user-1',
      '放点 Pink Floyd'
    );
  });

  it('handles quick actions through the session runtime', async () => {
    const actionEvents: ServerRadioEvent[] = [{ type: 'dj_speak', text: '好，我给你切下一首。' }];
    const sessionService = {
      getSnapshot: vi.fn(async () => session),
      handleAction: vi.fn(async () => ({ events: actionEvents })),
    };
    const app = Fastify();

    installTestAuth(app, 'user-1');
    await app.register(radioRoutes, { prefix: '/api/radio', sessionService: sessionService as any });

    const response = await app.inject({
      method: 'POST',
      url: '/api/radio/sessions/session-1/actions',
      payload: {
        action: 'skip',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ events: actionEvents });
    expect(response.json()).not.toHaveRawCliOutput();
    expect(sessionService.handleAction).toHaveBeenCalledWith(
      'session-1',
      'user-1',
      expect.objectContaining({ type: 'quick_action', action: 'skip' })
    );
  });

  it('handles playback progress through the session runtime', async () => {
    const progressEvents: ServerRadioEvent[] = [{ type: 'dj_speak', text: '下一首来了。' }];
    const sessionService = {
      getSnapshot: vi.fn(async () => session),
      handleProgress: vi.fn(async () => ({ events: progressEvents })),
    };
    const app = Fastify();

    installTestAuth(app, 'user-1');
    await app.register(radioRoutes, { prefix: '/api/radio', sessionService: sessionService as any });

    const response = await app.inject({
      method: 'POST',
      url: '/api/radio/sessions/session-1/progress',
      payload: {
        playing: true,
        progress: 0.9,
        volume: 1,
        timestamp: 1771430400000,
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ events: progressEvents });
    expect(response.json()).not.toHaveRawCliOutput();
    expect(sessionService.handleProgress).toHaveBeenCalledWith('session-1', 'user-1', {
      type: 'playback_status',
      playing: true,
      progress: 0.9,
      volume: 1,
      timestamp: 1771430400000,
    });
  });

  it('validates session input before invoking the runtime', async () => {
    const sessionService = {
      createOrResume: vi.fn(),
    };
    const app = Fastify();

    installTestAuth(app, 'user-1');
    await app.register(radioRoutes, { prefix: '/api/radio', sessionService: sessionService as any });

    const response = await app.inject({
      method: 'POST',
      url: '/api/radio/sessions',
      payload: {
        mode: 'bad-mode',
      },
    });

    expect(response.statusCode).toBe(400);
    expect(sessionService.createOrResume).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated radio calls before invoking the runtime', async () => {
    const sessionService = {
      createOrResume: vi.fn(),
    };
    const app = Fastify();

    installRejectingAuth(app);
    await app.register(radioRoutes, { prefix: '/api/radio', sessionService: sessionService as any });

    const response = await app.inject({
      method: 'POST',
      url: '/api/radio/sessions',
      payload: {},
    });

    expect(response.statusCode).toBe(401);
    expect(sessionService.createOrResume).not.toHaveBeenCalled();
  });
});

expect.extend({
  toHaveRawCliOutput(received: unknown) {
    const keys = collectKeys(received);
    const leaked = keys.filter((key) => key === 'stdout' || key === 'stderr');
    const pass = leaked.length > 0;

    return {
      pass,
      message: () =>
        pass
          ? `expected response not to include raw CLI output fields, found ${leaked.join(', ')}`
          : 'expected response to include raw CLI output',
    };
  },
});

function collectKeys(value: unknown): string[] {
  if (!value || typeof value !== 'object') {
    return [];
  }

  if (Array.isArray(value)) {
    return value.flatMap((item) => collectKeys(item));
  }

  return Object.entries(value).flatMap(([key, nestedValue]) => [key, ...collectKeys(nestedValue)]);
}

function installTestAuth(app: ReturnType<typeof Fastify>, userId: string) {
  app.decorate('authenticate', async (request: any) => {
    request.user = { sub: userId, email: `${userId}@example.test` };
  });
}

function installRejectingAuth(app: ReturnType<typeof Fastify>) {
  app.decorate('authenticate', async (_request: any, reply: any) => {
    return reply.code(401).send({ error: 'Unauthorized', message: 'Invalid or missing token' });
  });
}
