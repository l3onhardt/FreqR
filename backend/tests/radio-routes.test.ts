import { describe, expect, it, vi } from 'vitest';
import Fastify from 'fastify';
import musicRoutes from '../src/routes/music.js';
import radioRoutes from '../src/routes/radio.js';
import type { NcmMusicPort } from '../src/services/radio-dj.service.js';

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

  it('starts a radio DJ session from a user request', async () => {
    const music: NcmMusicPort = {
      getStatus: vi.fn(async () => ({
        installed: true,
        configured: true,
        loggedIn: true,
        version: '1.2.3',
        message: 'ncm-cli is ready',
      })),
      searchSongs: vi.fn(async () => [
        {
          title: 'Time',
          artist: 'Pink Floyd',
          encryptedId: 'encrypted-time',
          originalId: '1002',
          playable: true,
          url: 'https://music.163.com/#/song?id=1002',
        },
      ]),
      playSong: vi.fn(async () => undefined),
    };
    const app = Fastify();

    await app.register(radioRoutes, { prefix: '/api/radio', music });

    const response = await app.inject({
      method: 'POST',
      url: '/api/radio/start',
      payload: {
        userId: 'user-1',
        userRequest: '放点 Pink Floyd',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      session: {
        userId: 'user-1',
        status: 'playing',
        nowPlaying: {
          title: 'Time',
          artist: 'Pink Floyd',
        },
      },
    });
  });

  it('validates radio start input before invoking the DJ service', async () => {
    const music: NcmMusicPort = {
      getStatus: vi.fn(),
      playSong: vi.fn(),
    };
    const app = Fastify();

    await app.register(radioRoutes, { prefix: '/api/radio', music });

    const response = await app.inject({
      method: 'POST',
      url: '/api/radio/start',
      payload: {
        userId: '',
      },
    });

    expect(response.statusCode).toBe(400);
    expect(music.getStatus).not.toHaveBeenCalled();
  });
});
