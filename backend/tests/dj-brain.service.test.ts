import { describe, expect, it } from 'vitest';
import { FallbackDjBrain, PiDjBrain } from '../src/services/dj-brain.service.js';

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
      quiet: false,
    });
  });
});
