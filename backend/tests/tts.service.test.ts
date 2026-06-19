import { describe, expect, it, vi } from 'vitest';
import { TtsService } from '../src/services/tts.service.js';

describe('TtsService', () => {
  it('returns text-only when no provider is configured', async () => {
    const service = new TtsService();

    await expect(service.speak('你好')).resolves.toEqual({
      text: '你好',
      mode: 'text_only',
    });
  });

  it('uses audio result from provider when available', async () => {
    const provider = vi.fn(async () => ({
      audioUrl: 'data:audio/wav;base64,AAAA',
      durationSeconds: 1.4,
    }));
    const service = new TtsService({ provider });

    await expect(service.speak('下一首')).resolves.toEqual({
      text: '下一首',
      mode: 'audio',
      audioUrl: 'data:audio/wav;base64,AAAA',
      durationSeconds: 1.4,
    });
  });

  it('falls back to text-only when provider fails', async () => {
    const service = new TtsService({
      provider: vi.fn(async () => {
        throw new Error('tts down');
      }),
    });

    await expect(service.speak('下一首')).resolves.toEqual({
      text: '下一首',
      mode: 'text_only',
    });
  });
});
