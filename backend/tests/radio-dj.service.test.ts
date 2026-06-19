import { describe, expect, it, vi } from 'vitest';
import { RadioDjService, type NcmMusicPort } from '../src/services/radio-dj.service.js';

describe('RadioDjService', () => {
  it('starts a radio session with a DJ intro and the first playable recommendation', async () => {
    const music: NcmMusicPort = {
      getStatus: vi.fn(async () => ({
        installed: true,
        configured: true,
        loggedIn: true,
        version: '1.2.3',
        message: 'ncm-cli is ready',
      })),
      getDailyRecommendations: vi.fn(async () => [
        {
          title: 'First Light',
          artist: 'Radio Artist',
          encryptedId: 'encrypted-song-id',
          originalId: '1001',
          playable: true,
          url: 'https://music.163.com/#/song?id=1001',
        },
      ]),
      playSong: vi.fn(async () => undefined),
    };

    const service = new RadioDjService({ music });
    const result = await service.startSession({
      userId: 'user-1',
      mood: '深夜',
      source: 'daily',
    });

    expect(music.getDailyRecommendations).toHaveBeenCalledWith(10);
    expect(music.playSong).toHaveBeenCalledWith({
      encryptedId: 'encrypted-song-id',
      originalId: '1001',
    });
    expect(result).toMatchObject({
      userId: 'user-1',
      status: 'playing',
      nowPlaying: {
        title: 'First Light',
        artist: 'Radio Artist',
        originalId: '1001',
      },
    });
    expect(result.events[0]).toMatchObject({
      type: 'dj_speak',
      text: expect.stringContaining('深夜'),
    });
    expect(result.events[1]).toMatchObject({
      type: 'track_started',
      track: {
        title: 'First Light',
        artist: 'Radio Artist',
      },
    });
  });

  it('does not start playback when ncm-cli is not ready', async () => {
    const music: NcmMusicPort = {
      getStatus: vi.fn(async () => ({
        installed: true,
        configured: true,
        loggedIn: false,
        version: '1.2.3',
        message: 'ncm-cli is not logged in. Run ncm-cli login on the host.',
      })),
      getDailyRecommendations: vi.fn(),
      playSong: vi.fn(),
    };

    const service = new RadioDjService({ music });
    const result = await service.startSession({
      userId: 'user-1',
      mood: 'morning',
      source: 'daily',
    });

    expect(result).toEqual({
      userId: 'user-1',
      status: 'setup_required',
      events: [
        {
          type: 'setup_required',
          message: 'ncm-cli is not logged in. Run ncm-cli login on the host.',
        },
      ],
    });
    expect(music.getDailyRecommendations).not.toHaveBeenCalled();
    expect(music.playSong).not.toHaveBeenCalled();
  });

  it('uses user requests as search intent before playing the first result', async () => {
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

    const service = new RadioDjService({ music });
    const result = await service.startSession({
      userId: 'user-1',
      userRequest: '放点 Pink Floyd',
      source: 'request',
    });

    expect(music.searchSongs).toHaveBeenCalledWith('放点 Pink Floyd', '用户点歌：放点 Pink Floyd');
    expect(music.playSong).toHaveBeenCalledWith({
      encryptedId: 'encrypted-time',
      originalId: '1002',
    });
    expect(result.nowPlaying).toMatchObject({
      title: 'Time',
      artist: 'Pink Floyd',
    });
  });
});
