interface FetchResponseLike {
  ok: boolean;
  status: number;
  headers: {
    get(name: string): string | null;
  };
  arrayBuffer(): Promise<ArrayBuffer>;
  json?(): Promise<unknown>;
}

interface FetchInitLike {
  method: 'POST';
  headers: Record<string, string>;
  body: string;
}

type FetchLike = (input: string, init: FetchInitLike) => Promise<FetchResponseLike>;

export interface MimoTtsProviderOptions {
  apiKey: string;
  apiBase: string;
  model?: string;
  voice?: string;
  fetchImpl?: FetchLike;
}

export interface MimoTtsAudio {
  audioUrl: string;
}

export class MimoTtsProvider {
  private readonly apiKey: string;
  private readonly apiBase: string;
  private readonly model: string;
  private readonly voice: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: MimoTtsProviderOptions) {
    this.apiKey = options.apiKey;
    this.apiBase = options.apiBase.replace(/\/+$/, '');
    this.model = options.model ?? 'mimo-v2-tts';
    this.voice = options.voice ?? 'mimo_default';
    this.fetchImpl = options.fetchImpl ?? (globalThis.fetch.bind(globalThis) as FetchLike);
  }

  async synthesize(text: string): Promise<MimoTtsAudio> {
    const response = await this.fetchImpl(`${this.apiBase}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.model,
        messages: [{ role: 'assistant', content: text }],
        voice: this.voice,
      }),
    });

    if (!response.ok) {
      throw new Error(`MiMo TTS request failed with status ${response.status}`);
    }

    const payload = response.json
      ? await response.json()
      : JSON.parse(Buffer.from(await response.arrayBuffer()).toString('utf8'));
    const audioData = extractAudioData(payload);
    if (!audioData) {
      throw new Error('MiMo TTS response did not include audio data');
    }

    return {
      audioUrl: `data:audio/wav;base64,${audioData}`,
    };
  }
}

function extractAudioData(payload: unknown): string | null {
  if (!isRecord(payload) || !Array.isArray(payload.choices)) {
    return null;
  }

  for (const choice of payload.choices) {
    if (!isRecord(choice) || !isRecord(choice.message) || !isRecord(choice.message.audio)) {
      continue;
    }

    const data = choice.message.audio.data;
    if (typeof data === 'string' && data.length > 0) {
      return data;
    }
  }

  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
