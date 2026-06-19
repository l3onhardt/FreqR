import { describe, expect, it } from 'vitest';
import '../src/types/context.js';
import '../src/types/dj.js';
import '../src/types/music.js';
import '../src/types/radio.js';
import type { Track } from '../src/types/music.js';
import type { ServerRadioEvent } from '../src/types/radio.js';
import type { DjBrain, DjDecisionInput } from '../src/types/dj.js';

describe('backend contract types', () => {
  it('keeps track ids separated for CLI playback and public links', () => {
    const track: Track = {
      title: 'Time',
      artist: 'Pink Floyd',
      encryptedId: 'encrypted-time',
      originalId: '1002',
      playable: true,
      source: 'search',
      url: 'https://music.163.com/#/song?id=1002',
    };

    expect(track.encryptedId).toBe('encrypted-time');
    expect(track.originalId).toBe('1002');
  });

  it('supports setup-required realtime events without raw CLI output', () => {
    const event: ServerRadioEvent = {
      type: 'setup_required',
      reason: 'cli_missing',
      message: 'ncm-cli is not installed',
    };

    expect(event.type).toBe('setup_required');
  });

  it('defines the DJ brain port used by Pi and fallback implementations', async () => {
    const brain: DjBrain = {
      async decideNext(input: DjDecisionInput) {
        return {
          kind: 'play_track',
          djText: `Playing ${input.requestText}`,
          searchQuery: input.requestText ?? 'daily recommendation',
          quiet: false,
        };
      },
    };

    await expect(
      brain.decideNext({
        userId: 'user-1',
        requestText: '放点 Pink Floyd',
        context: { localTime: '23:00', timeOfDay: 'night' },
        recentTracks: [],
      })
    ).resolves.toMatchObject({ kind: 'play_track' });
  });
});
