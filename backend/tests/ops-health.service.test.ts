import { describe, expect, it, vi } from 'vitest';
import { OpsHealthService } from '../src/services/ops-health.service.js';

describe('OpsHealthService', () => {
  it('reports component health without secrets', async () => {
    const health = new OpsHealthService({
      database: vi.fn(async () => true),
      redis: vi.fn(async () => false),
      cli: vi.fn(async () => ({
        installed: false,
        configured: false,
        loggedIn: false,
        message: 'missing',
      })),
      pi: vi.fn(async () => true),
      tts: vi.fn(async () => true),
    });

    await expect(health.getHealth()).resolves.toEqual({
      status: 'degraded',
      components: {
        database: { ok: true },
        redis: { ok: false },
        cli: { ok: false, message: 'missing' },
        pi: { ok: true },
        tts: { ok: true },
      },
    });
  });

  it('redacts secret-like CLI health messages', async () => {
    const health = new OpsHealthService({
      database: vi.fn(async () => true),
      redis: vi.fn(async () => true),
      cli: vi.fn(async () => ({
        installed: true,
        configured: false,
        loggedIn: false,
        message:
          'API key没有设置，请配置 App IDs abc123 privateKey super-secret-token stdout stderr redis://localhost:6379',
      })),
      pi: vi.fn(async () => true),
      tts: vi.fn(async () => true),
    });

    const result = await health.getHealth();

    expect(result.components.cli.message).toBe('ncm-cli is not ready');
    expect(JSON.stringify(result)).not.toMatch(
      /abc123|super-secret-token|stdout|stderr|redis:\/\/localhost/i
    );
  });
});
