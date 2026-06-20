import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import jwtPlugin from '../src/plugins/jwt.js';

describe('jwtPlugin auth bypass', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      DATABASE_URL: 'postgresql://test',
      JWT_SECRET: 'test-secret',
      NODE_ENV: 'development',
      PORT: '3000',
      AUTH_BYPASS: 'true',
    };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('uses a local test user for protected routes when development auth bypass is enabled', async () => {
    const app = Fastify();
    await app.register(jwtPlugin);
    app.get('/protected', { onRequest: [app.authenticate] }, async (request) => ({
      user: request.user,
    }));

    const response = await app.inject({ method: 'GET', url: '/protected' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      user: {
        sub: 'local-test-user',
        email: 'local@test.freqradio',
      },
    });

    await app.close();
  });
});
