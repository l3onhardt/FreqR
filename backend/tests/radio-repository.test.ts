import { afterEach, describe, expect, it, vi } from 'vitest';
import { RadioRepository } from '../src/repositories/radio.repository.js';
import type { Track } from '../src/types/music.js';
import type { ServerRadioEvent } from '../src/types/radio.js';

const track: Track = {
  title: 'Time',
  artist: 'Pink Floyd',
  album: 'The Dark Side of the Moon',
  encryptedId: 'encrypted-time',
  originalId: '1002',
  playable: true,
  source: 'search',
  url: 'https://music.163.com/#/song?id=1002',
};

const startedAt = new Date('2026-06-19T00:00:00.000Z');
const lastActiveAt = new Date('2026-06-19T00:05:00.000Z');

describe('RadioRepository', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('creates a session and returns a frontend snapshot', async () => {
    const prisma = {
      radioSession: {
        create: vi.fn(async () => ({
          id: 'session-1',
          userId: 'user-1',
          status: 'idle',
          mode: 'daily',
          mood: 'night',
          quiet: false,
          currentTrack: null,
          startedAt,
          lastActiveAt,
          queueItems: [],
        })),
      },
    };

    const repo = new RadioRepository(prisma as any);
    const snapshot = await repo.createSession({ userId: 'user-1', mode: 'daily', mood: 'night' });

    expect(prisma.radioSession.create).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        status: 'idle',
        mode: 'daily',
        mood: 'night',
      },
      include: { queueItems: { orderBy: { position: 'asc' } } },
    });
    expect(snapshot).toEqual({
      id: 'session-1',
      userId: 'user-1',
      status: 'idle',
      mode: 'daily',
      mood: 'night',
      quiet: false,
      currentTrack: undefined,
      queue: [],
      startedAt: '2026-06-19T00:00:00.000Z',
      lastActiveAt: '2026-06-19T00:05:00.000Z',
    });
  });

  it('loads an existing session snapshot with ordered queue items', async () => {
    const prisma = {
      radioSession: {
        findUnique: vi.fn(async () => ({
          id: 'session-1',
          userId: 'user-1',
          status: 'playing',
          mode: 'request',
          mood: null,
          quiet: true,
          currentTrack: track,
          startedAt,
          lastActiveAt,
          queueItems: [{ track }],
        })),
      },
    };

    const repo = new RadioRepository(prisma as any);
    const snapshot = await repo.getSessionSnapshot('session-1');

    expect(prisma.radioSession.findUnique).toHaveBeenCalledWith({
      where: { id: 'session-1' },
      include: { queueItems: { orderBy: { position: 'asc' } } },
    });
    expect(snapshot).toMatchObject({
      id: 'session-1',
      status: 'playing',
      mode: 'request',
      quiet: true,
      currentTrack: track,
      queue: [track],
    });
  });

  it('finds the most recent active session for a user', async () => {
    const prisma = {
      radioSession: {
        findFirst: vi.fn(async () => ({
          id: 'session-1',
          userId: 'user-1',
          status: 'playing',
          mode: 'daily',
          mood: null,
          quiet: false,
          currentTrack: track,
          startedAt,
          lastActiveAt,
          queueItems: [],
        })),
      },
    };

    const repo = new RadioRepository(prisma as any);
    const snapshot = await repo.findActiveSession('user-1');

    expect(prisma.radioSession.findFirst).toHaveBeenCalledWith({
      where: { userId: 'user-1', status: { not: 'ended' } },
      orderBy: { lastActiveAt: 'desc' },
      include: { queueItems: { orderBy: { position: 'asc' } } },
    });
    expect(snapshot).toMatchObject({ id: 'session-1', status: 'playing', currentTrack: track });
  });

  it('returns null when a session snapshot is missing', async () => {
    const prisma = {
      radioSession: {
        findUnique: vi.fn(async () => null),
      },
    };

    const repo = new RadioRepository(prisma as any);
    await expect(repo.getSessionSnapshot('missing-session')).resolves.toBeNull();
  });

  it('persists queue replacement with positions', async () => {
    const prisma = {
      $transaction: vi.fn(async (calls: unknown[]) => calls),
      playQueueItem: {
        deleteMany: vi.fn(),
        createMany: vi.fn(),
      },
    };

    const repo = new RadioRepository(prisma as any);
    await repo.replaceQueue('session-1', [track]);

    expect(prisma.playQueueItem.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: 'session-1' },
    });
    expect(prisma.playQueueItem.createMany).toHaveBeenCalledWith({
      data: [
        {
          sessionId: 'session-1',
          position: 0,
          status: 'queued',
          reason: 'search',
          track,
        },
      ],
    });
  });

  it('appends replayable server events', async () => {
    const prisma = {
      radioEvent: {
        create: vi.fn(async () => ({})),
      },
    };
    const event: ServerRadioEvent = {
      type: 'queue_updated',
      queue: [track],
    };

    const repo = new RadioRepository(prisma as any);
    await repo.appendEvent('session-1', event, false);

    expect(prisma.radioEvent.create).toHaveBeenCalledWith({
      data: {
        sessionId: 'session-1',
        type: 'queue_updated',
        payload: event,
        replayable: false,
      },
    });
  });

  it('records failed tracks with retry time', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-19T12:00:00.000Z'));
    const prisma = {
      failedTrack: {
        upsert: vi.fn(async () => ({})),
      },
    };

    const repo = new RadioRepository(prisma as any);
    await repo.recordFailedTrack(track, 'not_playable');

    expect(prisma.failedTrack.upsert).toHaveBeenCalledWith({
      where: { originalId: '1002' },
      create: {
        originalId: '1002',
        encryptedId: 'encrypted-time',
        title: 'Time',
        artist: 'Pink Floyd',
        reason: 'not_playable',
        retryAfter: new Date('2026-06-19T12:30:00.000Z'),
      },
      update: {
        encryptedId: 'encrypted-time',
        title: 'Time',
        artist: 'Pink Floyd',
        reason: 'not_playable',
        failedAt: new Date('2026-06-19T12:00:00.000Z'),
        retryAfter: new Date('2026-06-19T12:30:00.000Z'),
      },
    });
  });

  it('records play history for the owning session user', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-19T12:00:00.000Z'));
    const prisma = {
      radioSession: {
        findUnique: vi.fn(async () => ({ userId: 'user-1' })),
      },
      playHistory: {
        create: vi.fn(async () => ({})),
      },
    };

    const repo = new RadioRepository(prisma as any);
    await repo.recordPlayHistory(track, 'session-1', { mood: 'night' });

    expect(prisma.radioSession.findUnique).toHaveBeenCalledWith({
      where: { id: 'session-1' },
      select: { userId: true },
    });
    expect(prisma.playHistory.create).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        sessionId: 'session-1',
        songId: '1002',
        originalId: '1002',
        encryptedId: 'encrypted-time',
        songName: 'Time',
        artist: 'Pink Floyd',
        album: 'The Dark Side of the Moon',
        playedAt: new Date('2026-06-19T12:00:00.000Z'),
        source: 'search',
        userRequested: true,
        context: { mood: 'night' },
      },
    });
  });

  it('loads the saved taste profile for DJ context', async () => {
    const profile = { summary: '偏好艺术家：Pink Floyd。' };
    const prisma = {
      tasteProfile: {
        findUnique: vi.fn(async () => ({ profile })),
      },
    };

    const repo = new RadioRepository(prisma as any);
    await expect(repo.getTasteProfile('user-1')).resolves.toEqual(profile);

    expect(prisma.tasteProfile.findUnique).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      select: { profile: true },
    });
  });

  it('maps recent play history into DJ context tracks', async () => {
    const prisma = {
      playHistory: {
        findMany: vi.fn(async () => [
          {
            songName: 'Time',
            artist: 'Pink Floyd',
            album: 'The Dark Side of the Moon',
            originalId: '1002',
            encryptedId: 'encrypted-time',
            songId: '1002',
            source: 'search',
          },
        ]),
      },
    };

    const repo = new RadioRepository(prisma as any);
    await expect(repo.getRecentTracks('user-1', 5)).resolves.toEqual([track]);

    expect(prisma.playHistory.findMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', failureReason: null },
      orderBy: { playedAt: 'desc' },
      take: 5,
    });
  });

  it('rejects play history when the session is missing', async () => {
    const prisma = {
      radioSession: {
        findUnique: vi.fn(async () => null),
      },
      playHistory: {
        create: vi.fn(),
      },
    };

    const repo = new RadioRepository(prisma as any);
    await expect(repo.recordPlayHistory(track, 'missing-session')).rejects.toThrow(
      'Radio session not found: missing-session'
    );
    expect(prisma.playHistory.create).not.toHaveBeenCalled();
  });

  it('updates persistent session state with current track', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-19T12:00:00.000Z'));
    const prisma = {
      radioSession: {
        update: vi.fn(async () => ({})),
      },
    };

    const repo = new RadioRepository(prisma as any);
    await repo.updateSessionState('session-1', { status: 'playing', currentTrack: track });

    expect(prisma.radioSession.update).toHaveBeenCalledWith({
      where: { id: 'session-1' },
      data: {
        status: 'playing',
        currentTrack: track,
        lastActiveAt: new Date('2026-06-19T12:00:00.000Z'),
      },
    });
  });

  it('touches session activity while optionally changing status', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-19T12:00:00.000Z'));
    const prisma = {
      radioSession: {
        update: vi.fn(async () => ({})),
      },
    };

    const repo = new RadioRepository(prisma as any);
    await repo.touchSession('session-1', { status: 'paused' });

    expect(prisma.radioSession.update).toHaveBeenCalledWith({
      where: { id: 'session-1' },
      data: {
        status: 'paused',
        lastActiveAt: new Date('2026-06-19T12:00:00.000Z'),
      },
    });
  });

  it('persists quiet mode on the session and user preference', async () => {
    const prisma = {
      $transaction: vi.fn(async (calls: unknown[]) => calls),
      radioSession: {
        update: vi.fn(),
      },
      userPreference: {
        upsert: vi.fn(),
      },
    };

    const repo = new RadioRepository(prisma as any);
    await repo.setQuietMode('session-1', 'user-1', true);

    expect(prisma.radioSession.update).toHaveBeenCalledWith({
      where: { id: 'session-1' },
      data: { quiet: true, lastActiveAt: expect.any(Date) },
    });
    expect(prisma.userPreference.upsert).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      create: { userId: 'user-1', quiet: true },
      update: { quiet: true },
    });
  });

  it('ends a session', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-19T12:00:00.000Z'));
    const prisma = {
      radioSession: {
        update: vi.fn(async () => ({})),
      },
    };

    const repo = new RadioRepository(prisma as any);
    await repo.endSession('session-1');

    expect(prisma.radioSession.update).toHaveBeenCalledWith({
      where: { id: 'session-1' },
      data: {
        status: 'ended',
        endedAt: new Date('2026-06-19T12:00:00.000Z'),
      },
    });
  });
});
