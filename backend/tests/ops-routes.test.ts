import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import opsRoutes from '../src/routes/ops.js';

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
    const app = Fastify();
    app.decorate('prisma', { $queryRaw: vi.fn(async () => 1) });
    app.decorate('redis', { ping: vi.fn(async () => 'PONG') });
    const originalKey = process.env.MIMO_API_KEY;
    const originalBase = process.env.MIMO_API_BASE;
    delete process.env.MIMO_API_KEY;
    delete process.env.MIMO_API_BASE;

    try {
      await app.register(opsRoutes, { prefix: '/api/ops' });

      const response = await app.inject({ method: 'GET', url: '/api/ops/health' });

      expect(response.statusCode).toBe(200);
      expect(response.json().components.tts).toEqual({ ok: false });
    } finally {
      if (originalKey !== undefined) process.env.MIMO_API_KEY = originalKey;
      if (originalBase !== undefined) process.env.MIMO_API_BASE = originalBase;
      await app.close();
    }
  });

  it('reports Pi LLM as not ready when MiMo env is missing', async () => {
    const app = Fastify();
    app.decorate('prisma', { $queryRaw: vi.fn(async () => 1) });
    app.decorate('redis', { ping: vi.fn(async () => 'PONG') });
    const originalKey = process.env.MIMO_API_KEY;
    const originalBase = process.env.MIMO_API_BASE;
    delete process.env.MIMO_API_KEY;
    delete process.env.MIMO_API_BASE;

    try {
      await app.register(opsRoutes, { prefix: '/api/ops' });

      const response = await app.inject({ method: 'GET', url: '/api/ops/health' });

      expect(response.statusCode).toBe(200);
      expect(response.json().components.pi).toEqual({ ok: false });
    } finally {
      if (originalKey !== undefined) process.env.MIMO_API_KEY = originalKey;
      if (originalBase !== undefined) process.env.MIMO_API_BASE = originalBase;
      await app.close();
    }
  });
});
