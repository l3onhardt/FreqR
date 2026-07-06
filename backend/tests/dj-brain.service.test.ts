import { describe, expect, it, vi } from 'vitest';
import { FallbackDjBrain, PiDjBrain } from '../src/services/dj-brain.service.js';
import { MimoDjBrainProvider } from '../src/services/mimo-dj.provider.js';

describe('FallbackDjBrain', () => {
  it('turns user text into a playable search decision', async () => {
    const brain = new FallbackDjBrain();

    await expect(
      brain.decideNext({
        userId: 'user-1',
        requestText: '放点 Pink Floyd',
        context: { localTime: '23:00', timeOfDay: 'night' },
        recentTracks: [],
      }),
    ).resolves.toEqual({
      kind: 'play_track',
      searchQuery: '放点 Pink Floyd',
      djText: '收到，我按「放点 Pink Floyd」这个方向来接一首。',
      source: 'fallback',
      quiet: false,
    });
  });

  it('handles quick skip as a control decision', async () => {
    const brain = new FallbackDjBrain();

    await expect(
      brain.decideNext({
        userId: 'user-1',
        action: 'skip',
        context: { localTime: '10:00', timeOfDay: 'morning' },
        recentTracks: [],
      }),
    ).resolves.toMatchObject({
      kind: 'control',
      action: 'skip',
      quiet: false,
    });
  });

  it('uses time of day for autopilot daily recommendations', async () => {
    const brain = new FallbackDjBrain();

    await expect(
      brain.decideNext({
        userId: 'user-1',
        context: { localTime: '08:00', timeOfDay: 'morning' },
        recentTracks: [],
      }),
    ).resolves.toMatchObject({
      kind: 'play_track',
      searchQuery: 'morning daily recommendation',
    });
  });

  it('chooses the first candidate track as fallback', async () => {
    const brain = new FallbackDjBrain();

    await expect(
      brain.chooseTrack?.({
        userId: 'user-1',
        context: { localTime: '20:00', timeOfDay: 'evening' },
        recentTracks: [],
        candidates: [
          {
            title: 'First',
            artist: 'Artist A',
            encryptedId: 'enc-1',
            originalId: '1',
            playable: true,
            source: 'search',
            url: 'https://music.163.com/#/song?id=1',
          },
          {
            title: 'Second',
            artist: 'Artist B',
            encryptedId: 'enc-2',
            originalId: '2',
            playable: true,
            source: 'search',
            url: 'https://music.163.com/#/song?id=2',
          },
        ],
      }),
    ).resolves.toEqual({
      originalId: '1',
      source: 'fallback',
    });
  });
});

describe('PiDjBrain', () => {
  it('uses fallback decisions until real Pi configuration exists', async () => {
    const brain = new PiDjBrain();

    await expect(
      brain.decideNext({
        userId: 'user-1',
        requestText: '来点 city pop',
        context: { localTime: '20:00', timeOfDay: 'evening' },
        recentTracks: [],
      }),
    ).resolves.toEqual({
      kind: 'play_track',
      searchQuery: '来点 city pop',
      djText: '收到，我按「来点 city pop」这个方向来接一首。',
      source: 'fallback',
      quiet: false,
    });
  });

  it('uses a configured LLM brain before fallback decisions', async () => {
    const primary = {
      decideNext: vi.fn(async () => ({
        kind: 'play_track' as const,
        searchQuery: 'mellow city pop',
        djText: '我给你接一点顺滑的 city pop。',
        quiet: false,
      })),
    };
    const fallback = { decideNext: vi.fn() };
    const brain = new PiDjBrain({ primary, fallback });

    await expect(
      brain.decideNext({
        userId: 'user-1',
        requestText: '来点 city pop',
        context: { localTime: '20:00', timeOfDay: 'evening' },
        recentTracks: [],
      }),
    ).resolves.toEqual({
      kind: 'play_track',
      searchQuery: 'mellow city pop',
      djText: '我给你接一点顺滑的 city pop。',
      source: 'llm',
      quiet: false,
    });
    expect(primary.decideNext).toHaveBeenCalled();
    expect(fallback.decideNext).not.toHaveBeenCalled();
  });

  it('falls back when the configured LLM brain fails', async () => {
    const primary = {
      decideNext: vi.fn(async () => {
        throw new Error('llm unavailable');
      }),
    };
    const fallback = new FallbackDjBrain();
    const brain = new PiDjBrain({ primary, fallback });

    await expect(
      brain.decideNext({
        userId: 'user-1',
        requestText: '来点 city pop',
        context: { localTime: '20:00', timeOfDay: 'evening' },
        recentTracks: [],
      }),
    ).resolves.toEqual({
      kind: 'play_track',
      searchQuery: '来点 city pop',
      djText: '收到，我按「来点 city pop」这个方向来接一首。',
      source: 'fallback',
      quiet: false,
    });
  });
});

describe('MimoDjBrainProvider', () => {
  it('calls the MiMo chat completion endpoint and parses a structured DJ decision', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      choices: [
        {
          message: {
            content: JSON.stringify({
              kind: 'play_track',
              searchQuery: 'mellow city pop',
              djText: '我给你接一点顺滑的 city pop。',
              quiet: false,
            }),
          },
        },
      ],
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));
    const brain = new MimoDjBrainProvider({
      apiKey: 'test-key',
      apiBase: 'https://token-plan-sgp.xiaomimimo.com/v1',
      model: 'mimo-v2.5',
      fetchImpl,
    });

    await expect(
      brain.decideNext({
        userId: 'user-1',
        requestText: '来点 city pop',
        context: { localTime: '20:00', timeOfDay: 'evening' },
        recentTracks: [],
      }),
    ).resolves.toEqual({
      kind: 'play_track',
      searchQuery: 'mellow city pop',
      djText: '我给你接一点顺滑的 city pop。',
      source: 'llm',
      quiet: false,
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://token-plan-sgp.xiaomimimo.com/v1/chat/completions');
    expect(init.headers).toEqual({
      Authorization: 'Bearer test-key',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(init.body)).toMatchObject({
      model: 'mimo-v2.5',
      response_format: { type: 'json_object' },
    });
    expect(JSON.parse(init.body).messages[1].content).toContain('来点 city pop');
  });

  it('lets MiMo choose a track from backend search candidates', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      choices: [
        {
          message: {
            content: JSON.stringify({
              originalId: '2',
              reason: 'closer to the requested mood',
            }),
          },
        },
      ],
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));
    const brain = new MimoDjBrainProvider({
      apiKey: 'test-key',
      apiBase: 'https://token-plan-sgp.xiaomimimo.com/v1',
      model: 'mimo-v2.5',
      fetchImpl,
    });

    await expect(
      brain.chooseTrack?.({
        userId: 'user-1',
        requestText: 'play something nocturnal',
        context: { localTime: '23:00', timeOfDay: 'night' },
        recentTracks: [],
        candidates: [
          {
            title: 'First',
            artist: 'Artist A',
            encryptedId: 'enc-1',
            originalId: '1',
            playable: true,
            source: 'search',
            url: 'https://music.163.com/#/song?id=1',
          },
          {
            title: 'Second',
            artist: 'Artist B',
            encryptedId: 'enc-2',
            originalId: '2',
            playable: true,
            source: 'search',
            url: 'https://music.163.com/#/song?id=2',
          },
        ],
      }),
    ).resolves.toEqual({
      originalId: '2',
      reason: 'closer to the requested mood',
      source: 'llm',
    });

    expect(JSON.parse(fetchImpl.mock.calls[0][1].body).messages[1].content).toContain('Second');
  });
});
