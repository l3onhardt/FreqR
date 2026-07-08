import { describe, expect, it, vi } from 'vitest';
import { MusicSkillService } from '../src/services/music-skill.service.js';
import type { Track } from '../src/types/music.js';

const playable: Track = {
  title: 'Time',
  artist: 'Pink Floyd',
  encryptedId: 'encrypted-time',
  originalId: '1002',
  playable: true,
  source: 'search',
  url: 'https://music.163.com/#/song?id=1002',
};

const blocked: Track = {
  ...playable,
  title: 'Blocked',
  originalId: '9999',
  playable: false,
};

describe('MusicSkillService', () => {
  it('returns setup-required status before music operations', async () => {
    const cli = {
      getStatus: vi.fn(async () => ({
        installed: false,
        configured: false,
        loggedIn: false,
        message: 'missing',
      })),
    };

    const service = new MusicSkillService(cli as any);

    await expect(service.ensureReady()).resolves.toEqual({
      ready: false,
      reason: 'cli_missing',
      message: 'missing',
    });
  });

  it('filters search results to playable tracks and removes failed tracks', async () => {
    const cli = {
      searchSongs: vi.fn(async () => [blocked, playable]),
    };
    const failed = { isSuppressed: vi.fn((track: Track) => track.originalId === '9999') };
    const service = new MusicSkillService(cli as any, { failedTrackStore: failed as any });

    await expect(service.searchPlayable('Pink Floyd', '用户点歌：Pink Floyd')).resolves.toEqual([
      playable,
    ]);
  });

  it('falls back by artist when a selected track fails', async () => {
    const cli = {
      searchSongs: vi.fn(async () => [playable]),
    };
    const service = new MusicSkillService(cli as any);

    await expect(service.fallbackForFailedTrack({ ...playable, title: 'Bad' })).resolves.toEqual(
      playable
    );
    expect(cli.searchSongs).toHaveBeenCalledWith('Pink Floyd', '替换不可播放歌曲：Bad');
  });

  it('builds a daily queue from playable non-suppressed recommendations', async () => {
    const dailyPlayable: Track = { ...playable, source: 'daily' };
    const dailyBlocked: Track = { ...blocked, source: 'daily' };
    const cli = {
      getDailyRecommendations: vi.fn(async () => [dailyBlocked, dailyPlayable]),
    };
    const failed = { isSuppressed: vi.fn((track: Track) => track.originalId === '9999') };
    const service = new MusicSkillService(cli as any, { failedTrackStore: failed as any });

    await expect(service.getDailyQueue(3)).resolves.toEqual([dailyPlayable]);
    expect(cli.getDailyRecommendations).toHaveBeenCalledWith(3);
  });

  it('delegates playback and queue commands through ncm-cli only', async () => {
    const cli = {
      playSong: vi.fn(async () => undefined),
      addToQueue: vi.fn(async () => undefined),
    };
    const service = new MusicSkillService(cli as any);

    await service.playTrack(playable);
    await service.addToQueue(playable);

    expect(cli.playSong).toHaveBeenCalledWith(playable);
    expect(cli.addToQueue).toHaveBeenCalledWith(playable);
  });

  it('delegates playback controls and favorites through ncm-cli only', async () => {
    const cli = {
      pause: vi.fn(async () => undefined),
      resume: vi.fn(async () => undefined),
      previous: vi.fn(async () => undefined),
      getPlaybackState: vi.fn(async () => ({ playing: true, progress: 0.2, volume: 70 })),
      setVolume: vi.fn(async () => undefined),
      favorite: vi.fn(async () => undefined),
    };
    const service = new MusicSkillService(cli as any);

    await service.pausePlayback();
    await service.resumePlayback();
    await service.previousPlayback();
    await service.adjustVolume(10);
    await service.adjustVolume(-90);
    await service.favoriteTrack(playable);

    expect(cli.pause).toHaveBeenCalledWith();
    expect(cli.resume).toHaveBeenCalledWith();
    expect(cli.previous).toHaveBeenCalledWith();
    expect(cli.setVolume).toHaveBeenNthCalledWith(1, 80);
    expect(cli.setVolume).toHaveBeenNthCalledWith(2, 0);
    expect(cli.favorite).toHaveBeenCalledWith(playable);
  });

  it('returns playback state from ncm-cli when available', async () => {
    const state = { playing: true, currentTrack: playable, progress: 0.25, volume: 70 };
    const cli = {
      getPlaybackState: vi.fn(async () => state),
    };
    const service = new MusicSkillService(cli as any);

    await expect(service.getPlaybackState()).resolves.toEqual(state);
  });

  it('returns an idle playback state when ncm-cli state is unavailable', async () => {
    const service = new MusicSkillService({} as any);

    await expect(service.getPlaybackState()).resolves.toEqual({ playing: false, progress: 0 });
  });
});
