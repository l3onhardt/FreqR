import { describe, expect, it, vi } from 'vitest';
import {
  NcmCliCommandError,
  NcmCliQuotaError,
  NcmCliSetupError,
} from '../src/services/ncm-cli.service.js';
import { RadioSessionService } from '../src/services/radio-session.service.js';
import type { Track } from '../src/types/music.js';
import type { RadioSessionSnapshot } from '../src/types/radio.js';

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

const baseSession: RadioSessionSnapshot = {
  id: 'session-1',
  userId: 'user-1',
  status: 'idle',
  mode: 'daily',
  quiet: false,
  queue: [],
  startedAt: '2026-06-19T00:00:00.000Z',
  lastActiveAt: '2026-06-19T00:00:00.000Z',
};

describe('RadioSessionService', () => {
  it('rejects user requests when the session belongs to another user', async () => {
    const repo = {
      getSessionSnapshot: vi.fn(async () => ({ ...baseSession, userId: 'other-user' })),
      appendEvent: vi.fn(),
    };
    const music = readyMusic();
    const brain = { decideNext: vi.fn() };
    const service = new RadioSessionService(repo as any, music as any, brain as any);

    const result = await service.handleUserRequest('session-1', 'user-1', '放歌');

    expect(result.events).toEqual([
      {
        type: 'error',
        code: 'session_not_found',
        message: 'Session not found',
        recoverable: false,
      },
    ]);
    expect(brain.decideNext).not.toHaveBeenCalled();
    expect(repo.appendEvent).not.toHaveBeenCalled();
  });

  it('rejects progress and actions when the session belongs to another user', async () => {
    const repo = {
      getSessionSnapshot: vi.fn(async () => ({ ...baseSession, userId: 'other-user' })),
      touchSession: vi.fn(),
    };
    const music = readyMusic();
    const service = new RadioSessionService(repo as any, music as any, idleBrain() as any);

    const action = await service.handleAction('session-1', 'user-1', {
      type: 'quick_action',
      action: 'skip',
      timestamp: Date.now(),
    });
    const progress = await service.handleProgress('session-1', 'user-1', {
      type: 'playback_status',
      playing: true,
      progress: 0.9,
      volume: 1,
      timestamp: Date.now(),
    });

    expect(action.events[0]).toMatchObject({ type: 'error', code: 'session_not_found' });
    expect(progress.events[0]).toMatchObject({ type: 'error', code: 'session_not_found' });
    expect(repo.touchSession).not.toHaveBeenCalled();
  });

  it('resumes an active session and emits a snapshot instead of creating a duplicate', async () => {
    const repo = {
      findActiveSession: vi.fn(async () => baseSession),
      createSession: vi.fn(),
      appendEvent: vi.fn(),
    };

    const service = new RadioSessionService(repo as any, readyMusic() as any, idleBrain() as any);
    const result = await service.createOrResume({ userId: 'user-1', mode: 'daily' });

    expect(result.events).toEqual([{ type: 'session_snapshot', session: baseSession }]);
    expect(repo.createSession).not.toHaveBeenCalled();
    expect(repo.appendEvent).toHaveBeenCalledWith('session-1', {
      type: 'session_snapshot',
      session: baseSession,
    });
  });

  it('creates a session and emits a snapshot when no active session exists', async () => {
    const repo = {
      findActiveSession: vi.fn(async () => null),
      createSession: vi.fn(async () => baseSession),
      appendEvent: vi.fn(),
    };

    const service = new RadioSessionService(repo as any, readyMusic() as any, idleBrain() as any);
    const result = await service.createOrResume({ userId: 'user-1', mode: 'daily' });

    expect(result.events[0]).toMatchObject({ type: 'session_snapshot' });
    expect(repo.createSession).toHaveBeenCalledWith({ userId: 'user-1', mode: 'daily' });
  });

  it('handles setup-required without attempting playback and persists session status', async () => {
    const repo = {
      ...owningRepo(),
      appendEvent: vi.fn(),
      updateSessionState: vi.fn(),
    };
    const music = {
      ensureReady: vi.fn(async () => ({ ready: false, reason: 'cli_logged_out', message: 'login needed' })),
    };
    const brain = { decideNext: vi.fn() };

    const service = new RadioSessionService(repo as any, music as any, brain as any);
    const result = await service.handleUserRequest('session-1', 'user-1', '放点歌');

    expect(result.events).toEqual([
      { type: 'setup_required', reason: 'cli_logged_out', message: 'login needed' },
    ]);
    expect(repo.updateSessionState).toHaveBeenCalledWith('session-1', {
      status: 'setup_required',
    });
    expect(brain.decideNext).not.toHaveBeenCalled();
  });

  it('records play history and persists current playback state when a requested track plays', async () => {
    const repo = {
      ...owningRepo(),
      appendEvent: vi.fn(),
      replaceQueue: vi.fn(),
      recordPlayHistory: vi.fn(),
      updateSessionState: vi.fn(),
    };
    const music = {
      ...readyMusic(),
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
    expect(repo.updateSessionState).toHaveBeenCalledWith('session-1', {
      status: 'playing',
      currentTrack: track,
    });
  });

  it('plays the track selected by the DJ brain from search candidates', async () => {
    const repo = {
      ...owningRepo(),
      appendEvent: vi.fn(),
      replaceQueue: vi.fn(),
      recordPlayHistory: vi.fn(),
      updateSessionState: vi.fn(),
    };
    const music = {
      ...readyMusic(),
      searchPlayable: vi.fn(async () => [track, queuedTrack]),
      playTrack: vi.fn(async () => undefined),
    };
    const brain = {
      decideNext: vi.fn(async () => ({
        kind: 'play_track',
        searchQuery: 'Pink Floyd',
        djText: 'Picking from candidates.',
        source: 'llm',
        quiet: false,
      })),
      chooseTrack: vi.fn(async () => ({
        originalId: queuedTrack.originalId,
        source: 'llm',
      })),
    };

    const service = new RadioSessionService(repo as any, music as any, brain as any);
    const result = await service.handleUserRequest('session-1', 'user-1', 'play Pink Floyd');

    expect(brain.chooseTrack).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        requestText: 'play Pink Floyd',
        candidates: [track, queuedTrack],
      })
    );
    expect(music.playTrack).toHaveBeenCalledWith(queuedTrack);
    expect(result.events).toEqual([
      { type: 'dj_speak', text: 'Picking from candidates.', source: 'llm' },
      { type: 'play_song', track: queuedTrack, queue: [track] },
    ]);
    expect(repo.replaceQueue).toHaveBeenCalledWith('session-1', [track]);
  });

  it('marks DJ speech from fallback decisions', async () => {
    const repo = {
      ...owningRepo(),
      appendEvent: vi.fn(),
      replaceQueue: vi.fn(),
      recordPlayHistory: vi.fn(),
      updateSessionState: vi.fn(),
    };
    const music = {
      ...readyMusic(),
      searchPlayable: vi.fn(async () => [track]),
      playTrack: vi.fn(async () => undefined),
    };
    const brain = {
      decideNext: vi.fn(async () => ({
        kind: 'play_track',
        searchQuery: 'Pink Floyd Time',
        djText: '这首应该合适。',
        source: 'fallback',
        quiet: false,
      })),
    };

    const service = new RadioSessionService(repo as any, music as any, brain as any);
    const result = await service.handleUserRequest('session-1', 'user-1', '放 Time');

    expect(result.events[0]).toEqual({
      type: 'dj_speak',
      text: '这首应该合适。',
      source: 'fallback',
    });
    expect(repo.appendEvent).toHaveBeenCalledWith('session-1', {
      type: 'dj_speak',
      text: '这首应该合适。',
      source: 'fallback',
    });
  });

  it('passes taste profile, recent tracks, and current track into DJ decisions', async () => {
    const tasteProfile = {
      summary: '偏好艺术家：Pink Floyd。',
      topArtists: ['Pink Floyd'],
    };
    const repo = {
      ...owningRepo({ currentTrack: track }),
      getTasteProfile: vi.fn(async () => tasteProfile),
      getRecentTracks: vi.fn(async () => [queuedTrack]),
      appendEvent: vi.fn(),
      replaceQueue: vi.fn(),
      recordPlayHistory: vi.fn(),
      updateSessionState: vi.fn(),
    };
    const music = {
      ...readyMusic(),
      searchPlayable: vi.fn(async () => [track]),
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

    expect(repo.getTasteProfile).toHaveBeenCalledWith('user-1');
    expect(repo.getRecentTracks).toHaveBeenCalledWith('user-1', 5);
    expect(brain.decideNext).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        requestText: '放 Time',
        currentTrack: track,
        recentTracks: [queuedTrack],
        tasteProfile,
      })
    );
  });

  it('adds TTS audio to DJ speech events when a TTS provider is configured', async () => {
    const repo = {
      ...owningRepo(),
      appendEvent: vi.fn(),
      replaceQueue: vi.fn(),
      recordPlayHistory: vi.fn(),
      updateSessionState: vi.fn(),
    };
    const music = {
      ...readyMusic(),
      searchPlayable: vi.fn(async () => [track]),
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
    const tts = {
      speak: vi.fn(async (text: string) => ({
        text,
        mode: 'audio',
        audioUrl: 'data:audio/mpeg;base64,AQID',
        durationSeconds: 1.2,
      })),
    };

    const service = new RadioSessionService(repo as any, music as any, brain as any, tts as any);
    const result = await service.handleUserRequest('session-1', 'user-1', '放 Time');

    expect(tts.speak).toHaveBeenCalledWith('这首应该合适。');
    expect(result.events[0]).toEqual({
      type: 'dj_speak',
      text: '这首应该合适。',
      audioUrl: 'data:audio/mpeg;base64,AQID',
      durationSeconds: 1.2,
    });
    expect(repo.appendEvent).toHaveBeenCalledWith('session-1', {
      type: 'dj_speak',
      text: '这首应该合适。',
      durationSeconds: 1.2,
    });
  });

  it('turns CLI setup failures during playback into setup-required events', async () => {
    const repo = {
      ...owningRepo(),
      appendEvent: vi.fn(),
      updateSessionState: vi.fn(),
      replaceQueue: vi.fn(),
      recordPlayHistory: vi.fn(),
      touchSession: vi.fn(),
    };
    const music = {
      ...readyMusic(),
      searchPlayable: vi.fn(async () => [track]),
      playTrack: vi.fn(async () => {
        throw new NcmCliSetupError('ncm-cli is not logged in. Run ncm-cli login on the host.', 'cli_logged_out');
      }),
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

    const result = await service.handleUserRequest('session-1', 'user-1', '放 Time');

    expect(result.events).toEqual([
      {
        type: 'setup_required',
        reason: 'cli_logged_out',
        message: 'ncm-cli is not logged in. Run ncm-cli login on the host.',
      },
    ]);
    expect(repo.recordPlayHistory).not.toHaveBeenCalled();
    expect(repo.replaceQueue).not.toHaveBeenCalled();
  });

  it('turns CLI command failures during search into safe recoverable radio errors', async () => {
    const repo = {
      ...owningRepo(),
      appendEvent: vi.fn(),
      touchSession: vi.fn(),
    };
    const music = {
      ...readyMusic(),
      searchPlayable: vi.fn(async () => {
        throw new NcmCliCommandError('failed with token:[redacted]');
      }),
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

    await expect(service.handleUserRequest('session-1', 'user-1', '放 Time')).resolves.toEqual({
      events: [
        {
          type: 'error',
          code: 'cli_command_failed',
          message: 'ncm-cli command failed. Check backend setup and CLI capabilities.',
          recoverable: true,
        },
      ],
    });
  });

  it('turns CLI quota and command failures into safe recoverable radio errors', async () => {
    const repo = {
      ...owningRepo(),
      appendEvent: vi.fn(),
      updateSessionState: vi.fn(),
      replaceQueue: vi.fn(),
      recordPlayHistory: vi.fn(),
      touchSession: vi.fn(),
    };
    const brain = {
      decideNext: vi.fn(async () => ({
        kind: 'play_track',
        searchQuery: 'Pink Floyd Time',
        djText: '这首应该合适。',
        quiet: false,
      })),
    };
    const quotaService = new RadioSessionService(
      repo as any,
      {
        ...readyMusic(),
        searchPlayable: vi.fn(async () => [track]),
        playTrack: vi.fn(async () => {
          throw new NcmCliQuotaError('请求总量超限 token:[redacted]');
        }),
      } as any,
      brain as any
    );
    const commandService = new RadioSessionService(
      repo as any,
      {
        ...readyMusic(),
        searchPlayable: vi.fn(async () => [track]),
        playTrack: vi.fn(async () => {
          throw new NcmCliCommandError('privateKey=[redacted] exploded');
        }),
      } as any,
      brain as any
    );

    await expect(quotaService.handleUserRequest('session-1', 'user-1', '放 Time')).resolves.toEqual({
      events: [
        {
          type: 'error',
          code: 'cli_quota_exceeded',
          message: 'ncm-cli quota exceeded. Try again later.',
          recoverable: true,
        },
      ],
    });
    await expect(commandService.handleUserRequest('session-1', 'user-1', '放 Time')).resolves.toEqual({
      events: [
        {
          type: 'error',
          code: 'cli_command_failed',
          message: 'ncm-cli command failed. Check backend setup and CLI capabilities.',
          recoverable: true,
        },
      ],
    });
  });

  it('prepares next track when progress reaches threshold and touches session activity', async () => {
    const repo = {
      getSessionSnapshot: vi.fn(async () => ({ ...baseSession, status: 'playing', currentTrack: track })),
      appendEvent: vi.fn(),
      replaceQueue: vi.fn(),
      recordPlayHistory: vi.fn(),
      updateSessionState: vi.fn(),
      touchSession: vi.fn(),
    };
    const music = {
      ...readyMusic(),
      getDailyQueue: vi.fn(async () => [fallbackTrack]),
      playTrack: vi.fn(async () => undefined),
    };

    const service = new RadioSessionService(repo as any, music as any, idleBrain() as any);
    const result = await service.handleProgress('session-1', 'user-1', {
      playing: true,
      progress: 0.86,
      volume: 1,
      timestamp: Date.now(),
    });

    expect(result.events.some((event) => event.type === 'play_song')).toBe(true);
    expect(repo.touchSession).toHaveBeenCalledWith('session-1', { status: 'playing' });
    expect(repo.updateSessionState).toHaveBeenCalledWith('session-1', {
      status: 'playing',
      currentTrack: fallbackTrack,
    });
  });

  it('uses the persisted queue once for repeated high-progress reports', async () => {
    const repo = {
      getSessionSnapshot: vi.fn(async () => ({
        ...baseSession,
        status: 'playing',
        currentTrack: track,
        queue: [queuedTrack],
      })),
      appendEvent: vi.fn(),
      replaceQueue: vi.fn(),
      recordPlayHistory: vi.fn(),
      updateSessionState: vi.fn(),
      touchSession: vi.fn(),
    };
    const music = {
      ...readyMusic(),
      getDailyQueue: vi.fn(async () => [fallbackTrack]),
      playTrack: vi.fn(async () => undefined),
    };

    const service = new RadioSessionService(repo as any, music as any, idleBrain() as any);
    const status = {
      playing: true,
      progress: 0.9,
      volume: 1,
      timestamp: Date.now(),
    };

    const first = await service.handleProgress('session-1', 'user-1', status);
    const second = await service.handleProgress('session-1', 'user-1', {
      ...status,
      timestamp: status.timestamp + 1,
    });

    expect(first.events).toEqual([
      { type: 'dj_speak', text: '下一首来了。', source: 'fallback' },
      { type: 'play_song', track: queuedTrack, queue: [] },
    ]);
    expect(second.events).toEqual([]);
    expect(music.getDailyQueue).not.toHaveBeenCalled();
    expect(music.playTrack).toHaveBeenCalledTimes(1);
    expect(music.playTrack).toHaveBeenCalledWith(queuedTrack);
    expect(repo.recordPlayHistory).toHaveBeenCalledTimes(1);
  });

  it('polls host playback state and advances the queue without browser progress', async () => {
    const repo = {
      getSessionSnapshot: vi.fn(async () => ({
        ...baseSession,
        status: 'playing',
        currentTrack: track,
        queue: [queuedTrack],
      })),
      appendEvent: vi.fn(),
      replaceQueue: vi.fn(),
      recordPlayHistory: vi.fn(),
      updateSessionState: vi.fn(),
      touchSession: vi.fn(),
    };
    const music = {
      ...readyMusic(),
      getPlaybackState: vi.fn(async () => ({ playing: true, progress: 0.9, volume: 70 })),
      playTrack: vi.fn(async () => undefined),
    };
    const service = new RadioSessionService(repo as any, music as any, idleBrain() as any);

    const result = await service.pollPlayback('session-1', 'user-1');

    expect(music.getPlaybackState).toHaveBeenCalled();
    expect(result.events).toEqual([
      { type: 'dj_speak', text: '下一首来了。', source: 'fallback' },
      { type: 'play_song', track: queuedTrack, queue: [] },
    ]);
    expect(music.playTrack).toHaveBeenCalledWith(queuedTrack);
  });

  it('clears the progress guard when playback drops below the threshold', async () => {
    const repo = {
      getSessionSnapshot: vi.fn(async () => ({ ...baseSession, status: 'playing', currentTrack: track })),
      appendEvent: vi.fn(),
      replaceQueue: vi.fn(),
      recordPlayHistory: vi.fn(),
      updateSessionState: vi.fn(),
      touchSession: vi.fn(),
    };
    const music = {
      ...readyMusic(),
      getDailyQueue: vi.fn(async () => [track]),
      playTrack: vi.fn(async () => undefined),
    };

    const service = new RadioSessionService(repo as any, music as any, idleBrain() as any);

    await service.handleProgress('session-1', 'user-1', {
      playing: true,
      progress: 0.9,
      volume: 1,
      timestamp: Date.now(),
    });
    await service.handleProgress('session-1', 'user-1', {
      playing: true,
      progress: 0.5,
      volume: 1,
      timestamp: Date.now() + 1,
    });
    await service.handleProgress('session-1', 'user-1', {
      playing: true,
      progress: 0.9,
      volume: 1,
      timestamp: Date.now() + 2,
    });

    expect(music.playTrack).toHaveBeenCalledTimes(2);
    expect(repo.recordPlayHistory).toHaveBeenCalledTimes(2);
  });

  it('quick skip plays the next queued track instead of only speaking', async () => {
    const repo = {
      getSessionSnapshot: vi.fn(async () => ({
        ...baseSession,
        status: 'playing',
        currentTrack: track,
        queue: [queuedTrack],
      })),
      appendEvent: vi.fn(),
      replaceQueue: vi.fn(),
      recordPlayHistory: vi.fn(),
      updateSessionState: vi.fn(),
    };
    const music = {
      ...readyMusic(),
      getDailyQueue: vi.fn(async () => [fallbackTrack]),
      playTrack: vi.fn(async () => undefined),
    };
    const service = new RadioSessionService(repo as any, music as any, controlBrain('skip') as any);

    const result = await service.handleAction('session-1', 'user-1', {
      type: 'quick_action',
      action: 'skip',
      timestamp: Date.now(),
    });

    expect(result.events).toEqual([
      { type: 'dj_speak', text: '好，我给你切下一首。' },
      { type: 'play_song', track: queuedTrack, queue: [] },
    ]);
    expect(music.playTrack).toHaveBeenCalledWith(queuedTrack);
    expect(repo.updateSessionState).toHaveBeenCalledWith('session-1', {
      status: 'playing',
      currentTrack: queuedTrack,
    });
  });

  it('quick random pulls a fresh daily queue when the current queue is empty', async () => {
    const repo = {
      getSessionSnapshot: vi.fn(async () => ({ ...baseSession, status: 'playing', currentTrack: track })),
      appendEvent: vi.fn(),
      replaceQueue: vi.fn(),
      recordPlayHistory: vi.fn(),
      updateSessionState: vi.fn(),
    };
    const music = {
      ...readyMusic(),
      getDailyQueue: vi.fn(async () => [fallbackTrack]),
      playTrack: vi.fn(async () => undefined),
    };
    const service = new RadioSessionService(repo as any, music as any, controlBrain('random') as any);

    await service.handleAction('session-1', 'user-1', {
      type: 'quick_action',
      action: 'random',
      timestamp: Date.now(),
    });

    expect(music.getDailyQueue).toHaveBeenCalledWith(5);
    expect(music.playTrack).toHaveBeenCalledWith(fallbackTrack);
  });

  it('pause and resume update persistent session status and call playback controls', async () => {
    const repo = {
      ...owningRepo(),
      appendEvent: vi.fn(),
      updateSessionState: vi.fn(),
      touchSession: vi.fn(),
    };
    const music = {
      ...readyMusic(),
      pausePlayback: vi.fn(async () => undefined),
      resumePlayback: vi.fn(async () => undefined),
    };
    const service = new RadioSessionService(repo as any, music as any, controlBrain('pause') as any);

    await service.handleAction('session-1', 'user-1', {
      type: 'quick_action',
      action: 'pause',
      timestamp: Date.now(),
    });
    await service.handleAction('session-1', 'user-1', {
      type: 'quick_action',
      action: 'resume',
      timestamp: Date.now() + 1,
    });

    expect(music.pausePlayback).toHaveBeenCalled();
    expect(music.resumePlayback).toHaveBeenCalled();
    expect(repo.updateSessionState).toHaveBeenCalledWith('session-1', { status: 'paused' });
    expect(repo.updateSessionState).toHaveBeenCalledWith('session-1', { status: 'playing' });
  });

  it('host playback controls do not wait for LLM or TTS', async () => {
    const repo = {
      ...owningRepo(),
      appendEvent: vi.fn(),
      updateSessionState: vi.fn(),
      touchSession: vi.fn(),
    };
    const music = {
      ...readyMusic(),
      previousPlayback: vi.fn(async () => undefined),
      adjustVolume: vi.fn(async () => undefined),
    };
    const brain = {
      decideNext: vi.fn(async () => ({
        kind: 'control',
        action: 'previous',
        djText: 'slow model text',
        quiet: false,
      })),
    };
    const tts = {
      speak: vi.fn(async () => ({
        mode: 'audio',
        audioUrl: 'data:audio/mpeg;base64,AQID',
      })),
    };
    const service = new RadioSessionService(repo as any, music as any, brain as any, tts as any);

    const previous = await service.handleAction('session-1', 'user-1', {
      type: 'quick_action',
      action: 'previous',
      timestamp: Date.now(),
    });
    const volumeUp = await service.handleAction('session-1', 'user-1', {
      type: 'quick_action',
      action: 'volume_up',
      timestamp: Date.now() + 1,
    });
    await service.handleAction('session-1', 'user-1', {
      type: 'quick_action',
      action: 'volume_down',
      timestamp: Date.now() + 2,
    });

    expect(brain.decideNext).not.toHaveBeenCalled();
    expect(tts.speak).not.toHaveBeenCalled();
    expect(music.previousPlayback).toHaveBeenCalledWith();
    expect(music.adjustVolume).toHaveBeenNthCalledWith(1, 10);
    expect(music.adjustVolume).toHaveBeenNthCalledWith(2, -10);
    expect(previous.events[0]).toEqual({
      type: 'dj_speak',
      text: '回到上一首。',
      source: 'fallback',
    });
    expect(volumeUp.events[0]).toEqual({
      type: 'dj_speak',
      text: '音量调高一点。',
      source: 'fallback',
    });
  });

  it('turns quick-action CLI command failures into safe recoverable radio errors', async () => {
    const repo = {
      ...owningRepo(),
      appendEvent: vi.fn(),
      touchSession: vi.fn(),
      updateSessionState: vi.fn(),
    };
    const music = {
      ...readyMusic(),
      pausePlayback: vi.fn(async () => {
        throw new NcmCliCommandError('secret=[redacted] failed');
      }),
    };
    const service = new RadioSessionService(repo as any, music as any, controlBrain('pause') as any);

    await expect(
      service.handleAction('session-1', 'user-1', {
        type: 'quick_action',
        action: 'pause',
        timestamp: Date.now(),
      })
    ).resolves.toEqual({
      events: [
        {
          type: 'error',
          code: 'cli_command_failed',
          message: 'ncm-cli command failed. Check backend setup and CLI capabilities.',
          recoverable: true,
        },
      ],
    });
    expect(repo.updateSessionState).not.toHaveBeenCalledWith('session-1', { status: 'paused' });
  });

  it('quiet and favorite persist user-facing preferences and backend favorite intent', async () => {
    const repo = {
      getSessionSnapshot: vi.fn(async () => ({ ...baseSession, currentTrack: track })),
      appendEvent: vi.fn(),
      setQuietMode: vi.fn(),
      touchSession: vi.fn(),
    };
    const music = {
      ...readyMusic(),
      favoriteTrack: vi.fn(async () => undefined),
    };
    const service = new RadioSessionService(repo as any, music as any, controlBrain('quiet') as any);

    await service.handleAction('session-1', 'user-1', {
      type: 'quick_action',
      action: 'quiet',
      timestamp: Date.now(),
    });
    await service.handleAction('session-1', 'user-1', {
      type: 'quick_action',
      action: 'favorite',
      timestamp: Date.now() + 1,
    });

    expect(repo.setQuietMode).toHaveBeenCalledWith('session-1', 'user-1', true);
    expect(music.favoriteTrack).toHaveBeenCalledWith(track);
  });
});

function readyMusic() {
  return {
    ensureReady: vi.fn(async () => ({ ready: true, message: 'ready' })),
  };
}

function owningRepo(patch: Partial<RadioSessionSnapshot> = {}) {
  return {
    getSessionSnapshot: vi.fn(async () => ({ ...baseSession, ...patch })),
  };
}

function idleBrain() {
  return {
    decideNext: vi.fn(async () => ({
      kind: 'stay_idle',
      djText: '收到。',
      quiet: false,
    })),
  };
}

function controlBrain(action: string) {
  return {
    decideNext: vi.fn(async () => ({
      kind: 'control',
      action,
      djText: action === 'skip' ? '好，我给你切下一首。' : '收到。',
      quiet: action === 'quiet',
    })),
  };
}
