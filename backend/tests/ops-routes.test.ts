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
});
