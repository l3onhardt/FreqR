import { describe, expect, it, vi } from 'vitest';
import Fastify from 'fastify';
import { TasteRepository } from '../src/repositories/taste.repository.js';
import tasteRoutes from '../src/routes/taste.js';
import { MimoTasteProvider } from '../src/services/mimo-taste.provider.js';
import { TasteService, type TasteRepositoryPort } from '../src/services/taste.service.js';
import type { TasteProfileDto } from '../src/services/taste.service.js';

const emptyRepo = (): TasteRepositoryPort => ({
  saveProfile: vi.fn(async (_userId, profile) => profile),
});

const profile: TasteProfileDto = {
  summary: '偏好艺术家：Pink Floyd。',
  topArtists: ['Pink Floyd'],
  topAlbums: [],
  topSources: ['liked'],
  sourceCounts: { likedSongs: 1, playHistory: 0 },
  sampleSize: 1,
  updatedAt: '2026-06-19T10:00:00.000Z',
};

describe('TasteService', () => {
  it('distills a statistical profile from liked songs when no LLM is configured', async () => {
    const music = {
      getLikedSongs: vi.fn(async () => [
        { title: 'Time', artist: 'Pink Floyd', source: 'liked' },
        { title: 'Money', artist: 'Pink Floyd', source: 'liked' },
        { title: 'Heroes', artist: 'David Bowie', source: 'liked' },
      ]),
    };
    const repo = emptyRepo();
    const service = new TasteService(music, repo, {
      now: () => new Date('2026-06-19T10:00:00.000Z'),
    });

    await expect(service.distill('user-1')).resolves.toMatchObject({
      summary: expect.stringContaining('Pink Floyd'),
      topArtists: ['Pink Floyd', 'David Bowie'],
      sourceCounts: { likedSongs: 3, playHistory: 0 },
      updatedAt: '2026-06-19T10:00:00.000Z',
    });
    expect(repo.saveProfile).toHaveBeenCalledWith('user-1', expect.objectContaining({ sampleSize: 3 }));
  });

  it('distills from backend play history when liked songs are unavailable', async () => {
    const repo: TasteRepositoryPort = {
      saveProfile: vi.fn(async (_userId, profile) => profile),
      getPlayHistory: vi.fn(async () => [
        {
          title: 'Digital Love',
          artist: 'Daft Punk',
          album: 'Discovery',
          source: 'daily',
          playedAt: '2026-06-19T08:00:00.000Z',
        },
        {
          title: 'One More Time',
          artist: 'Daft Punk',
          album: 'Discovery',
          source: 'request',
          playedAt: '2026-06-19T09:00:00.000Z',
        },
        {
          title: 'Midnight City',
          artist: 'M83',
          source: 'daily',
          playedAt: '2026-06-19T09:30:00.000Z',
        },
      ]),
    };
    const service = new TasteService({}, repo, {
      now: () => new Date('2026-06-19T10:00:00.000Z'),
    });

    await expect(service.distill('user-1')).resolves.toMatchObject({
      summary: expect.stringContaining('Daft Punk'),
      topArtists: ['Daft Punk', 'M83'],
      topSources: ['daily', 'request'],
      sourceCounts: { likedSongs: 0, playHistory: 3 },
      sampleSize: 3,
    });
    expect(repo.getPlayHistory).toHaveBeenCalledWith('user-1', 100);
  });

  it('combines liked songs and backend play history when both are available', async () => {
    const music = {
      getLikedSongs: vi.fn(async () => [
        { title: 'Time', artist: 'Pink Floyd', source: 'liked' },
      ]),
    };
    const repo: TasteRepositoryPort = {
      saveProfile: vi.fn(async (_userId, profile) => profile),
      getPlayHistory: vi.fn(async () => [
        { title: 'Money', artist: 'Pink Floyd', source: 'request' },
        { title: 'Heroes', artist: 'David Bowie', source: 'daily' },
      ]),
    };
    const service = new TasteService(music, repo, {
      now: () => new Date('2026-06-19T10:00:00.000Z'),
    });

    await expect(service.distill('user-1')).resolves.toMatchObject({
      topArtists: ['Pink Floyd', 'David Bowie'],
      sourceCounts: { likedSongs: 1, playHistory: 2 },
      sampleSize: 3,
    });
  });

  it('uses an LLM distiller when configured and keeps local evidence counts', async () => {
    const repo: TasteRepositoryPort = {
      saveProfile: vi.fn(async (_userId, savedProfile) => savedProfile),
      getPlayHistory: vi.fn(async () => [
        { title: 'Time', artist: 'Pink Floyd', album: 'The Dark Side of the Moon', source: 'request' },
        { title: 'Heroes', artist: 'David Bowie', source: 'daily' },
      ]),
    };
    const distiller = {
      distillTaste: vi.fn(async () => ({
        summary: 'Prefers cinematic classic rock with art-pop edges.',
        topArtists: ['Pink Floyd'],
        topAlbums: ['The Dark Side of the Moon'],
        topSources: ['request'],
      })),
    };
    const service = new TasteService({}, repo, {
      now: () => new Date('2026-06-19T10:00:00.000Z'),
      distiller,
    });

    await expect(service.distill('user-1')).resolves.toMatchObject({
      summary: 'Prefers cinematic classic rock with art-pop edges.',
      summarySource: 'llm',
      topArtists: ['Pink Floyd'],
      topAlbums: ['The Dark Side of the Moon'],
      topSources: ['request'],
      sourceCounts: { likedSongs: 0, playHistory: 2 },
      sampleSize: 2,
      updatedAt: '2026-06-19T10:00:00.000Z',
    });
    expect(distiller.distillTaste).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ title: 'Time', tasteSource: 'history' }),
      ])
    );
  });

  it('falls back to the statistical profile when the LLM distiller fails', async () => {
    const repo: TasteRepositoryPort = {
      saveProfile: vi.fn(async (_userId, savedProfile) => savedProfile),
      getPlayHistory: vi.fn(async () => [
        { title: 'Digital Love', artist: 'Daft Punk', album: 'Discovery', source: 'daily' },
      ]),
    };
    const service = new TasteService({}, repo, {
      now: () => new Date('2026-06-19T10:00:00.000Z'),
      distiller: {
        distillTaste: vi.fn(async () => {
          throw new Error('llm unavailable');
        }),
      },
    });

    await expect(service.distill('user-1')).resolves.toMatchObject({
      summary: expect.stringContaining('Daft Punk'),
      summarySource: 'fallback',
      topArtists: ['Daft Punk'],
      sourceCounts: { likedSongs: 0, playHistory: 1 },
      sampleSize: 1,
    });
  });

  it('returns a useful empty profile when no local music evidence exists', async () => {
    const service = new TasteService({}, emptyRepo(), {
      now: () => new Date('2026-06-19T10:00:00.000Z'),
    });

    await expect(service.distill('user-1')).resolves.toMatchObject({
      summary: '暂无足够音乐数据，先从播放历史和喜欢的歌曲里积累偏好。',
      topArtists: [],
      sourceCounts: { likedSongs: 0, playHistory: 0 },
      sampleSize: 0,
    });
  });
});

describe('TasteRepository', () => {
  it('finds users with recent play history and stale or missing taste profiles', async () => {
    const recentSince = new Date('2026-06-30T00:00:00.000Z');
    const staleBefore = new Date('2026-07-06T00:00:00.000Z');
    const prisma = {
      user: {
        findMany: vi.fn(async () => [{ id: 'user-1' }, { id: 'user-2' }]),
      },
    };
    const repo = new TasteRepository(prisma as any);

    await expect(
      repo.findUsersForTasteRefresh({ recentSince, staleBefore, limit: 2 })
    ).resolves.toEqual(['user-1', 'user-2']);

    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: {
        playHistory: {
          some: {
            failureReason: null,
            playedAt: { gte: recentSince },
          },
        },
        OR: [
          { tasteProfile: null },
          { tasteProfile: { lastDistilledAt: null } },
          { tasteProfile: { lastDistilledAt: { lt: staleBefore } } },
        ],
      },
      orderBy: { updatedAt: 'asc' },
      take: 2,
      select: { id: true },
    });
  });
});

describe('taste routes', () => {
  it('POST /api/taste/distill returns the distilled profile envelope', async () => {
    const tasteService = {
      distill: vi.fn(async () => profile),
    };
    const tasteRepository = {
      saveProfile: vi.fn(async (_userId: string, savedProfile: TasteProfileDto) => savedProfile),
    };
    const app = Fastify();

    installTestAuth(app, 'user-1');
    await app.register(tasteRoutes, {
      prefix: '/api/taste',
      tasteService: tasteService as unknown as TasteService,
      tasteRepository,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/api/taste/distill',
      payload: {},
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ profile });
    expect(tasteService.distill).toHaveBeenCalledWith('user-1');
  });

  it('wires an injected distiller into the default taste service', async () => {
    const tasteRepository: TasteRepositoryPort = {
      saveProfile: vi.fn(async (_userId, savedProfile) => savedProfile),
      getPlayHistory: vi.fn(async () => [
        { title: 'Time', artist: 'Pink Floyd', source: 'request' },
      ]),
    };
    const distiller = {
      distillTaste: vi.fn(async () => ({
        summary: 'Prefers long-form progressive rock.',
      })),
    };
    const app = Fastify();

    installTestAuth(app, 'user-1');
    await app.register(tasteRoutes, {
      prefix: '/api/taste',
      tasteRepository,
      distiller,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/api/taste/distill',
      payload: {},
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().profile).toMatchObject({
      summary: 'Prefers long-form progressive rock.',
      summarySource: 'llm',
    });
    expect(distiller.distillTaste).toHaveBeenCalled();
  });

  it('GET /api/taste/profile returns the saved profile envelope', async () => {
    const tasteService = {
      distill: vi.fn(),
    };
    const tasteRepository = {
      saveProfile: vi.fn(async (_userId: string, savedProfile: TasteProfileDto) => savedProfile),
      getProfile: vi.fn(async () => profile),
    };
    const app = Fastify();

    installTestAuth(app, 'user-1');
    await app.register(tasteRoutes, {
      prefix: '/api/taste',
      tasteService: tasteService as unknown as TasteService,
      tasteRepository,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/taste/profile',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ profile });
    expect(tasteRepository.getProfile).toHaveBeenCalledWith('user-1');
  });

  it('validates taste profile requests before invoking the service', async () => {
    const tasteService = {
      distill: vi.fn(),
    };
    const tasteRepository = {
      saveProfile: vi.fn(async (_userId: string, savedProfile: TasteProfileDto) => savedProfile),
    };
    const app = Fastify();

    installTestAuth(app, 'user-1');
    await app.register(tasteRoutes, {
      prefix: '/api/taste',
      tasteService: tasteService as unknown as TasteService,
      tasteRepository,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/api/taste/distill',
      payload: { userId: 'attacker-user' },
    });

    expect(response.statusCode).toBe(400);
    expect(tasteService.distill).not.toHaveBeenCalled();
  });

  it('returns 404 when a taste profile is missing', async () => {
    const tasteService = {
      distill: vi.fn(),
    };
    const tasteRepository = {
      saveProfile: vi.fn(async (_userId: string, savedProfile: TasteProfileDto) => savedProfile),
      getProfile: vi.fn(async () => null),
    };
    const app = Fastify();

    installTestAuth(app, 'missing-user');
    await app.register(tasteRoutes, {
      prefix: '/api/taste',
      tasteService: tasteService as unknown as TasteService,
      tasteRepository,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/taste/profile',
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: 'Not Found', message: 'Taste profile not found' });
    expect(tasteRepository.getProfile).toHaveBeenCalledWith('missing-user');
  });

  it('rejects unauthenticated taste calls before invoking the service', async () => {
    const tasteService = {
      distill: vi.fn(),
    };
    const tasteRepository = {
      saveProfile: vi.fn(async (_userId: string, savedProfile: TasteProfileDto) => savedProfile),
    };
    const app = Fastify();

    installRejectingAuth(app);
    await app.register(tasteRoutes, {
      prefix: '/api/taste',
      tasteService: tasteService as unknown as TasteService,
      tasteRepository,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/api/taste/distill',
      payload: {},
    });

    expect(response.statusCode).toBe(401);
    expect(tasteService.distill).not.toHaveBeenCalled();
  });
});

describe('MimoTasteProvider', () => {
  it('calls MiMo chat completions and parses a structured taste patch', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      choices: [
        {
          message: {
            content: JSON.stringify({
              summary: 'Prefers spacious progressive rock and dramatic art pop.',
              topArtists: ['Pink Floyd', 'David Bowie'],
              topAlbums: ['The Dark Side of the Moon'],
              topSources: ['request'],
            }),
          },
        },
      ],
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));
    const provider = new MimoTasteProvider({
      apiKey: 'test-key',
      apiBase: 'https://token-plan-sgp.xiaomimimo.com/v1',
      model: 'mimo-v2.5',
      fetchImpl,
    });

    await expect(provider.distillTaste([
      { title: 'Time', artist: 'Pink Floyd', album: 'The Dark Side of the Moon', source: 'request', tasteSource: 'history' },
      { title: 'Heroes', artist: 'David Bowie', source: 'daily', tasteSource: 'history' },
    ])).resolves.toEqual({
      summary: 'Prefers spacious progressive rock and dramatic art pop.',
      topArtists: ['Pink Floyd', 'David Bowie'],
      topAlbums: ['The Dark Side of the Moon'],
      topSources: ['request'],
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://token-plan-sgp.xiaomimimo.com/v1/chat/completions');
    expect(init.headers).toEqual({
      Authorization: 'Bearer test-key',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(init.body)).toMatchObject({
      model: 'mimo-v2.5',
      response_format: { type: 'json_object' },
    });
    expect(JSON.parse(init.body).messages[1].content).toContain('Pink Floyd');
  });
});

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
