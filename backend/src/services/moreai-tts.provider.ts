interface FetchResponseLike {
  ok: boolean;
  status: number;
  arrayBuffer(): Promise<ArrayBuffer>;
  json?(): Promise<unknown>;
}

interface FetchInitLike {
  method: 'POST';
  headers: Record<string, string>;
  body: string;
}

type FetchLike = (input: string, init: FetchInitLike) => Promise<FetchResponseLike>;

export interface MoreAiTtsProviderOptions {
  apiKey: string;
  apiBase?: string;
  model?: string;
  voice?: string;
  fetchImpl?: FetchLike;
}

export interface MoreAiTtsAudio {
  audioUrl: string;
}

export class MoreAiTtsProvider {
  private readonly apiKey: string;
  private readonly apiBase: string;
  private readonly model: string;
  private readonly voice: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: MoreAiTtsProviderOptions) {
    this.apiKey = options.apiKey;
    this.apiBase = (options.apiBase ?? 'https://api.moreai.cloud/v1').replace(/\/+$/, '');
    this.model = options.model ?? 'speech-2.8-hd';
    this.voice = options.voice ?? 'male-qn-qingse';
    this.fetchImpl = options.fetchImpl ?? (globalThis.fetch.bind(globalThis) as FetchLike);
  }

  async synthesize(text: string): Promise<MoreAiTtsAudio> {
    const response = await this.fetchImpl(`${this.apiBase}/t2a_v2`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.model,
        text,
        voice_setting: { voice_id: this.voice, speed: 1 },
        audio_setting: { format: 'mp3', sample_rate: 32000, bitrate: 128000 },
      }),
    });

    if (!response.ok) {
      throw new Error(`MoreAI TTS request failed with status ${response.status}`);
    }

    const payload = response.json
      ? await response.json()
      : JSON.parse(Buffer.from(await response.arrayBuffer()).toString('utf8'));
    const audioHex = extractAudioHex(payload);
    if (!audioHex) {
      throw new Error('MoreAI TTS response did not include audio data');
    }

    return {
      audioUrl: `data:audio/mp3;base64,${Buffer.from(audioHex, 'hex').toString('base64')}`,
    };
  }
}

function extractAudioHex(payload: unknown): string | null {
  if (!isRecord(payload) || !isRecord(payload.data)) {
    return null;
  }

  const audio = payload.data.audio;
  return typeof audio === 'string' && audio.length > 0 ? audio : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
