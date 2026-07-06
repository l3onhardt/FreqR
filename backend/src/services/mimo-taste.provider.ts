import type {
  TasteDistiller,
  TasteEvidenceTrack,
  TasteProfilePatch,
} from './taste.service.js';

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

export interface MimoTasteProviderOptions {
  apiKey: string;
  apiBase: string;
  model?: string;
  fetchImpl?: FetchLike;
}

export class MimoTasteProvider implements TasteDistiller {
  private readonly apiKey: string;
  private readonly apiBase: string;
  private readonly model: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: MimoTasteProviderOptions) {
    this.apiKey = options.apiKey;
    this.apiBase = options.apiBase.replace(/\/+$/, '');
    this.model = options.model ?? 'mimo-v2.5';
    this.fetchImpl = options.fetchImpl ?? (globalThis.fetch.bind(globalThis) as FetchLike);
  }

  async distillTaste(evidence: TasteEvidenceTrack[]): Promise<TasteProfilePatch> {
    const response = await this.fetchImpl(`${this.apiBase}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.model,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: [
              'You summarize music taste for FreqRadio, a local-first private AI DJ.',
              'Return only valid JSON.',
              'Shape: {"summary":"...","topArtists":["..."],"topAlbums":["..."],"topSources":["..."]}.',
              'Keep summary short, specific, and useful for choosing the next song.',
            ].join('\n'),
          },
          {
            role: 'user',
            content: JSON.stringify({
              tracks: evidence.slice(0, 50).map((track) => ({
                title: track.title,
                artist: track.artist,
                album: track.album,
                source: track.source,
                tasteSource: track.tasteSource,
              })),
            }),
          },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`MiMo taste request failed with status ${response.status}`);
    }

    const payload = response.json
      ? await response.json()
      : JSON.parse(Buffer.from(await response.arrayBuffer()).toString('utf8'));
    const content = extractAssistantContent(payload);
    const patch = content ? toTastePatch(JSON.parse(stripJsonFences(content))) : null;
    if (!patch) {
      throw new Error('MiMo taste response did not include a valid profile patch');
    }

    return patch;
  }
}

function extractAssistantContent(payload: unknown): string | null {
  if (!isRecord(payload) || !Array.isArray(payload.choices)) {
    return null;
  }

  for (const choice of payload.choices) {
    if (!isRecord(choice) || !isRecord(choice.message)) {
      continue;
    }

    const content = choice.message.content;
    if (typeof content === 'string' && content.trim()) {
      return content;
    }
  }

  return null;
}

function stripJsonFences(content: string): string {
  const trimmed = content.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);

  return fenced ? fenced[1].trim() : trimmed;
}

function toTastePatch(value: unknown): TasteProfilePatch | null {
  if (!isRecord(value) || typeof value.summary !== 'string' || !value.summary.trim()) {
    return null;
  }

  return {
    summary: value.summary.trim(),
    topArtists: stringList(value.topArtists),
    topAlbums: stringList(value.topAlbums),
    topSources: stringList(value.topSources),
  };
}

function stringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const items = value.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean);

  return items.length > 0 ? items : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
