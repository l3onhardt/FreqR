import Fastify from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const connect = vi.fn();
const disconnect = vi.fn();
const ping = vi.fn();
const on = vi.fn();
const queryRaw = vi.fn();
const prismaConnect = vi.fn();
const prismaDisconnect = vi.fn();
const poolEnd = vi.fn();

vi.mock('ioredis', () => ({
  default: class RedisMock {
    constructor(readonly url: string) {}

    connect = connect;
    disconnect = disconnect;
    ping = ping;

    on(...args: unknown[]) {
      on(...args);
      return this;
    }
  },
}));

vi.mock('@prisma/client', () => ({
  PrismaClient: class PrismaClientMock {
    $connect = prismaConnect;
    $disconnect = prismaDisconnect;
    $queryRaw = queryRaw;
  },
}));

vi.mock('@prisma/adapter-pg', () => ({
  PrismaPg: class PrismaPgMock {},
}));

vi.mock('pg', () => ({
  default: {
    Pool: class PoolMock {
      end = poolEnd;
    },
  },
}));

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

vi.mock('../src/config/env.js', () => ({
  loadEnv: () => ({
    database: {
      url: 'postgresql://test',
    },
    redis: {
      url: 'rediss://:super-secret-token@cache.example.com:6380',
    },
    jwt: {
      secret: 'test-secret',
      accessTokenExpiry: '15m',
      refreshTokenExpiry: '7d',
    },
    server: {
      port: 3000,
      nodeEnv: 'test' as const,
    },
    mimo: {
      apiKey: undefined,
      apiBase: undefined,
      llmModel: 'mimo-v2.5',
      ttsModel: 'mimo-v2-tts',
      ttsVoice: 'mimo_default',
    },
    deepseek: {
      apiKey: undefined,
      apiBase: 'https://api.deepseek.com',
      llmModel: 'deepseek-v4-flash',
    },
    moreaiTts: {
      apiKey: undefined,
      apiBase: 'https://api.moreai.cloud/v1',
      model: 'speech-2.8-hd',
      voice: 'male-qn-qingse',
      timeoutMs: 2500,
    },
  }),
}));

describe('redisPlugin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaConnect.mockResolvedValue(undefined);
    prismaDisconnect.mockResolvedValue(undefined);
    poolEnd.mockResolvedValue(undefined);
    queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    ping.mockRejectedValue(new Error('NOAUTH password required'));
  });

  it('decorates Fastify even when Redis is unavailable', async () => {
    const { default: redisPlugin } = await import('../src/plugins/redis.js');
    const app = Fastify({ logger: false });
    connect.mockRejectedValueOnce(new Error('connection refused'));

    app.register(redisPlugin);
    await app.ready();

    expect(app.redis).toBeDefined();

    await app.close();
    expect(disconnect).toHaveBeenCalled();
  });

  it('keeps buildApp available when Redis startup is degraded', async () => {
    const { buildApp } = await import('../src/app.js');
    connect.mockRejectedValueOnce(
      new Error('connect rediss://:super-secret-token@cache.example.com:6380 failed')
    );
    const app = await buildApp();

    const response = await app.inject({ method: 'GET', url: '/api/ops/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toHaveProperty('components.redis.ok', false);

    await app.close();
  });

  it('redacts Redis URLs and generic secret markers from degraded startup logs', async () => {
    const { default: redisPlugin } = await import('../src/plugins/redis.js');
    const warn = vi.fn();
    const app = Fastify({
      loggerInstance: {
        child: () => ({ warn, info: vi.fn(), error: vi.fn(), debug: vi.fn(), trace: vi.fn(), fatal: vi.fn() }),
        warn,
        info: vi.fn(),
        error: vi.fn(),
        debug: vi.fn(),
        trace: vi.fn(),
        fatal: vi.fn(),
      } as never,
    });
    connect.mockRejectedValueOnce(
      new Error(
        'connect rediss://:super-secret-token@cache.example.com:6380 failed with password=abc token=def secret:ghi pwd:mno'
      )
    );

    app.register(redisPlugin);
    await app.ready();

    const serializedLogs = JSON.stringify(warn.mock.calls);
    expect(serializedLogs).not.toContain('super-secret-token');
    expect(serializedLogs).not.toContain('cache.example.com');
    expect(serializedLogs).not.toContain('password=abc');
    expect(serializedLogs).not.toContain('token=def');
    expect(serializedLogs).not.toContain('secret:ghi');
    expect(serializedLogs).not.toContain('pwd:mno');
    expect(serializedLogs).toContain('[redacted]');

    await app.close();
  });
});
