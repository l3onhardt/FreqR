import { describe, expect, it, vi } from 'vitest';
import { MimoTtsProvider } from '../src/services/mimo-tts.provider.js';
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

  it('generates a data audio URL through the MiMo TTS chat endpoint', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      choices: [
        {
          message: {
            audio: {
              data: 'AQID',
            },
          },
        },
      ],
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));
    const provider = new MimoTtsProvider({
      apiKey: 'test-key',
      apiBase: 'https://token-plan-sgp.xiaomimimo.com/v1',
      model: 'mimo-v2-tts',
      voice: 'mimo_default',
      fetchImpl,
    });

    await expect(provider.synthesize('下一首来了。')).resolves.toEqual({
      audioUrl: 'data:audio/wav;base64,AQID',
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://token-plan-sgp.xiaomimimo.com/v1/chat/completions',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer test-key',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'mimo-v2-tts',
          messages: [{ role: 'assistant', content: '下一首来了。' }],
          voice: 'mimo_default',
        }),
      })
    );
  });
});
