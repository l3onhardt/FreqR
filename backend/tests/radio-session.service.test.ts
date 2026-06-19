import { describe, expect, it, vi } from 'vitest';
import { RadioSessionService } from '../src/services/radio-session.service.js';
import type { Track } from '../src/types/music.js';

const track: Track = {
  title: 'Time',
  artist: 'Pink Floyd',
  encryptedId: 'encrypted-time',
  originalId: '1002',
  playable: true,
  source: 'search',
  url: 'https://music.163.com/#/song?id=1002',
};

describe('RadioSessionService', () => {
  it('creates a session and emits a snapshot', async () => {
    const repo = {
      createSession: vi.fn(async () => ({
        id: 'session-1',
        userId: 'user-1',
        status: 'idle',
        mode: 'daily',
        quiet: false,
        queue: [],
        startedAt: '2026-06-19T00:00:00.000Z',
        lastActiveAt: '2026-06-19T00:00:00.000Z',
      })),
      appendEvent: vi.fn(),
    };
    const music = {
      ensureReady: vi.fn(async () => ({ ready: true, message: 'ready' })),
      getDailyQueue: vi.fn(async () => [track]),
      playTrack: vi.fn(async () => undefined),
    };
    const brain = {
      decideNext: vi.fn(async () => ({
        kind: 'play_track',
        searchQuery: 'daily',
        djText: '开一首。',
        quiet: false,
      })),
    };

    const service = new RadioSessionService(repo as any, music as any, brain as any);
    const result = await service.createOrResume({ userId: 'user-1', mode: 'daily' });

    expect(result.events[0]).toMatchObject({ type: 'session_snapshot' });
  });

  it('handles setup-required without attempting playback', async () => {
    const repo = { appendEvent: vi.fn() };
    const music = {
      ensureReady: vi.fn(async () => ({ ready: false, reason: 'cli_logged_out', message: 'login needed' })),
    };
    const brain = { decideNext: vi.fn() };

    const service = new RadioSessionService(repo as any, music as any, brain as any);
    const result = await service.handleUserRequest('session-1', 'user-1', '放点歌');

    expect(result.events).toEqual([
      { type: 'setup_required', reason: 'cli_logged_out', message: 'login needed' },
    ]);
    expect(brain.decideNext).not.toHaveBeenCalled();
  });

  it('prepares next track when progress reaches threshold', async () => {
    const repo = {
      getSessionSnapshot: vi.fn(async () => ({
        id: 'session-1',
        userId: 'user-1',
        status: 'playing',
        mode: 'daily',
        quiet: false,
        currentTrack: track,
        queue: [],
        startedAt: '2026-06-19T00:00:00.000Z',
        lastActiveAt: '2026-06-19T00:00:00.000Z',
      })),
      appendEvent: vi.fn(),
      replaceQueue: vi.fn(),
    };
    const music = {
      ensureReady: vi.fn(async () => ({ ready: true, message: 'ready' })),
      getDailyQueue: vi.fn(async () => [track]),
      playTrack: vi.fn(async () => undefined),
    };
    const brain = {
      decideNext: vi.fn(async () => ({
        kind: 'play_track',
        searchQuery: 'daily',
        djText: '下一首来了。',
        quiet: false,
      })),
    };

    const service = new RadioSessionService(repo as any, music as any, brain as any);
    const result = await service.handleProgress('session-1', {
      playing: true,
      progress: 0.86,
      volume: 1,
      timestamp: Date.now(),
    });

    expect(result.events.some((event) => event.type === 'play_song')).toBe(true);
  });
});
