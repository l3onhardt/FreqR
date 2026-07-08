import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import opsRoutes from '../src/routes/ops.js';

vi.mock('../src/services/ncm-cli.service.js', () => ({
  NcmCliService: class NcmCliServiceMock {
    getStatus = vi.fn(async () => ({
      installed: true,
      configured: true,
      loggedIn: true,
      message: 'ncm-cli is ready',
    }));
  },
}));

describe('opsRoutes', () => {
  it('serves operations health at /api/ops/health', async () => {
    const healthService = {
      getHealth: vi.fn(async () => ({
        status: 'ok' as const,
        components: {
          database: { ok: true },
          redis: { ok: true },
          cli: { ok: true, message: 'ncm-cli is ready' },
          pi: { ok: true },
          tts: { ok: true },
        },
      })),
    };
    const app = Fastify();

    await app.register(opsRoutes, { prefix: '/api/ops', healthService });

    const response = await app.inject({ method: 'GET', url: '/api/ops/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      components: {
        database: { ok: true },
        redis: { ok: true },
        cli: { ok: true, message: 'ncm-cli is ready' },
        pi: { ok: true },
        tts: { ok: true },
      },
    });
    expect(healthService.getHealth).toHaveBeenCalled();

    await app.close();
  });

  it('reports TTS as not ready when MiMo env is missing', async () => {
    const healthService = {
      getHealth: vi.fn(async () => ({
        status: 'degraded' as const,
        components: {
          database: { ok: true },
          redis: { ok: true },
          cli: { ok: true, message: 'ncm-cli is ready' },
          pi: { ok: true },
          tts: { ok: false },
        },
      })),
    };
    const app = Fastify();

    try {
      await app.register(opsRoutes, { prefix: '/api/ops', healthService });

      const response = await app.inject({ method: 'GET', url: '/api/ops/health' });

      expect(response.statusCode).toBe(200);
      expect(response.json().components.tts).toEqual({ ok: false });
    } finally {
      await app.close();
    }
  });

  it('reports Pi LLM as not ready when MiMo env is missing', async () => {
    const healthService = {
      getHealth: vi.fn(async () => ({
        status: 'degraded' as const,
        components: {
          database: { ok: true },
          redis: { ok: true },
          cli: { ok: true, message: 'ncm-cli is ready' },
          pi: { ok: false },
          tts: { ok: true },
        },
      })),
    };
    const app = Fastify();

    try {
      await app.register(opsRoutes, { prefix: '/api/ops', healthService });

      const response = await app.inject({ method: 'GET', url: '/api/ops/health' });

      expect(response.statusCode).toBe(200);
      expect(response.json().components.pi).toEqual({ ok: false });
    } finally {
      await app.close();
    }
  });

  it('reports MoreAI TTS as ready when configured', async () => {
    const app = Fastify();
    app.decorate('prisma', { $queryRaw: vi.fn(async () => 1) });
    app.decorate('redis', { ping: vi.fn(async () => 'PONG') });
    const originalKey = process.env.MOREAI_TTS_API_KEY;
    process.env.MOREAI_TTS_API_KEY = 'test-moreai-key';

    try {
      await app.register(opsRoutes, { prefix: '/api/ops' });

      const response = await app.inject({ method: 'GET', url: '/api/ops/health' });

      expect(response.statusCode).toBe(200);
      expect(response.json().components.tts).toEqual({ ok: true });
    } finally {
      if (originalKey === undefined) delete process.env.MOREAI_TTS_API_KEY;
      else process.env.MOREAI_TTS_API_KEY = originalKey;
      await app.close();
    }
  });

  it('reports DeepSeek LLM as ready when configured', async () => {
    const app = Fastify();
    app.decorate('prisma', { $queryRaw: vi.fn(async () => 1) });
    app.decorate('redis', { ping: vi.fn(async () => 'PONG') });
    const originalKey = process.env.DEEPSEEK_API_KEY;
    process.env.DEEPSEEK_API_KEY = 'test-deepseek-key';

    try {
      await app.register(opsRoutes, { prefix: '/api/ops' });

      const response = await app.inject({ method: 'GET', url: '/api/ops/health' });

      expect(response.statusCode).toBe(200);
      expect(response.json().components.pi).toEqual({ ok: true });
    } finally {
      if (originalKey === undefined) delete process.env.DEEPSEEK_API_KEY;
      else process.env.DEEPSEEK_API_KEY = originalKey;
      await app.close();
    }
  });

  it('uses Prisma raw SQL string ping for database health', async () => {
    const app = Fastify();
    const prisma = { $queryRawUnsafe: vi.fn(async () => 1) };
    app.decorate('prisma', prisma);
    app.decorate('redis', { ping: vi.fn(async () => 'PONG') });

    try {
      await app.register(opsRoutes, { prefix: '/api/ops' });

      const response = await app.inject({ method: 'GET', url: '/api/ops/health' });

      expect(response.statusCode).toBe(200);
      expect(response.json().components.database).toEqual({ ok: true });
      expect(prisma.$queryRawUnsafe).toHaveBeenCalledWith('SELECT 1');
    } finally {
      await app.close();
    }
  });
});
