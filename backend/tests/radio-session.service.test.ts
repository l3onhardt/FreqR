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

const queuedTrack: Track = {
  title: 'Money',
  artist: 'Pink Floyd',
  encryptedId: 'encrypted-money',
  originalId: '1003',
  playable: true,
  source: 'daily',
  url: 'https://music.163.com/#/song?id=1003',
};

const fallbackTrack: Track = {
  title: 'Us and Them',
  artist: 'Pink Floyd',
  encryptedId: 'encrypted-us-and-them',
  originalId: '1004',
  playable: true,
  source: 'daily',
  url: 'https://music.163.com/#/song?id=1004',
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

  it('records play history with user request context when a requested track plays', async () => {
    const repo = {
      appendEvent: vi.fn(),
      replaceQueue: vi.fn(),
      recordPlayHistory: vi.fn(),
    };
    const music = {
      ensureReady: vi.fn(async () => ({ ready: true, message: 'ready' })),
      searchPlayable: vi.fn(async () => [track, queuedTrack]),
      playTrack: vi.fn(async () => undefined),
    };
    const brain = {
      decideNext: vi.fn(async () => ({
        kind: 'play_track',
        searchQuery: 'Pink Floyd Time',
        djText: '这首应该合适。',
        quiet: false,
      })),
    };

    const service = new RadioSessionService(repo as any, music as any, brain as any);
    await service.handleUserRequest('session-1', 'user-1', '放 Time');

    expect(repo.recordPlayHistory).toHaveBeenCalledWith(track, 'session-1', {
      trigger: 'user_request',
      djText: '这首应该合适。',
    });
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
      recordPlayHistory: vi.fn(),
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

  it('uses the persisted queue once for repeated high-progress reports', async () => {
    const repo = {
      getSessionSnapshot: vi.fn(async () => ({
        id: 'session-1',
        userId: 'user-1',
        status: 'playing',
        mode: 'daily',
        quiet: false,
        currentTrack: track,
        queue: [queuedTrack],
        startedAt: '2026-06-19T00:00:00.000Z',
        lastActiveAt: '2026-06-19T00:00:00.000Z',
      })),
      appendEvent: vi.fn(),
      replaceQueue: vi.fn(),
      recordPlayHistory: vi.fn(),
    };
    const music = {
      ensureReady: vi.fn(async () => ({ ready: true, message: 'ready' })),
      getDailyQueue: vi.fn(async () => [fallbackTrack]),
      playTrack: vi.fn(async () => undefined),
    };
    const brain = { decideNext: vi.fn() };

    const service = new RadioSessionService(repo as any, music as any, brain as any);
    const status = {
      playing: true,
      progress: 0.9,
      volume: 1,
      timestamp: Date.now(),
    };

    const first = await service.handleProgress('session-1', status);
    const second = await service.handleProgress('session-1', { ...status, timestamp: status.timestamp + 1 });

    expect(first.events).toEqual([
      { type: 'dj_speak', text: '下一首来了。' },
      { type: 'play_song', track: queuedTrack, queue: [] },
    ]);
    expect(second.events).toEqual([]);
    expect(music.getDailyQueue).not.toHaveBeenCalled();
    expect(music.playTrack).toHaveBeenCalledTimes(1);
    expect(music.playTrack).toHaveBeenCalledWith(queuedTrack);
    expect(repo.recordPlayHistory).toHaveBeenCalledTimes(1);
    expect(repo.recordPlayHistory).toHaveBeenCalledWith(queuedTrack, 'session-1', {
      trigger: 'progress',
      djText: '下一首来了。',
    });
  });

  it('clears the progress guard when playback drops below the threshold', async () => {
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
      recordPlayHistory: vi.fn(),
    };
    const music = {
      ensureReady: vi.fn(async () => ({ ready: true, message: 'ready' })),
      getDailyQueue: vi.fn(async () => [track]),
      playTrack: vi.fn(async () => undefined),
    };
    const brain = { decideNext: vi.fn() };

    const service = new RadioSessionService(repo as any, music as any, brain as any);

    await service.handleProgress('session-1', {
      playing: true,
      progress: 0.9,
      volume: 1,
      timestamp: Date.now(),
    });
    await service.handleProgress('session-1', {
      playing: true,
      progress: 0.5,
      volume: 1,
      timestamp: Date.now() + 1,
    });
    await service.handleProgress('session-1', {
      playing: true,
      progress: 0.9,
      volume: 1,
      timestamp: Date.now() + 2,
    });

    expect(music.playTrack).toHaveBeenCalledTimes(2);
    expect(repo.recordPlayHistory).toHaveBeenCalledTimes(2);
  });
});
