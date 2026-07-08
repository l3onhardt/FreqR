import { describe, expect, it, vi } from 'vitest';
import { MimoTtsProvider } from '../src/services/mimo-tts.provider.js';
import { MoreAiTtsProvider } from '../src/services/moreai-tts.provider.js';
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

  it('falls back to text-only when provider exceeds the timeout budget', async () => {
    const provider = vi.fn(
      () =>
        new Promise<{ audioUrl: string }>((resolve) => {
          setTimeout(() => resolve({ audioUrl: 'data:audio/mp3;base64,AQID' }), 50);
        })
    );
    const service = new TtsService({ provider, timeoutMs: 5 } as any);

    await expect(service.speak('slow speech')).resolves.toEqual({
      text: 'slow speech',
      mode: 'text_only',
    });
    expect(provider).toHaveBeenCalledWith('slow speech');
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

  it('generates a data mp3 URL through the MoreAI MiniMax T2A endpoint', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      data: {
        audio: '010203',
      },
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));
    const provider = new MoreAiTtsProvider({
      apiKey: 'test-key',
      apiBase: 'https://api.moreai.cloud/v1',
      model: 'speech-2.8-hd',
      voice: 'male-qn-qingse',
      fetchImpl,
    });

    await expect(provider.synthesize('hello')).resolves.toEqual({
      audioUrl: 'data:audio/mp3;base64,AQID',
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://api.moreai.cloud/v1/t2a_v2',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer test-key',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'speech-2.8-hd',
          text: 'hello',
          voice_setting: { voice_id: 'male-qn-qingse', speed: 1 },
          audio_setting: { format: 'mp3', sample_rate: 32000, bitrate: 128000 },
        }),
      })
    );
  });
});
