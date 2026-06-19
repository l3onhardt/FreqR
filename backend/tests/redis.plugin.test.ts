import Fastify from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const connect = vi.fn();
const disconnect = vi.fn();
const ping = vi.fn();
const on = vi.fn();

vi.mock('ioredis', () => ({
  default: class RedisMock {
    connect = connect;
    disconnect = disconnect;
    ping = ping;

    on(...args: unknown[]) {
      on(...args);
      return this;
    }
  },
}));

vi.mock('../src/config/env.js', () => ({
  loadEnv: () => ({
    redis: {
      url: 'redis://localhost:6379',
    },
  }),
}));

describe('redisPlugin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
});
