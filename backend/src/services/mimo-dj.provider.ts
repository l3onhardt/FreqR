import type {
  DjBrain,
  DjDecision,
  DjDecisionInput,
  DjTrackChoice,
  DjTrackChoiceInput,
} from '../types/dj.js';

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

export interface MimoDjBrainProviderOptions {
  apiKey: string;
  apiBase: string;
  model?: string;
  fetchImpl?: FetchLike;
}

export class MimoDjBrainProvider implements DjBrain {
  private readonly apiKey: string;
  private readonly apiBase: string;
  private readonly model: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: MimoDjBrainProviderOptions) {
    this.apiKey = options.apiKey;
    this.apiBase = options.apiBase.replace(/\/+$/, '');
    this.model = options.model ?? 'mimo-v2.5';
    this.fetchImpl = options.fetchImpl ?? (globalThis.fetch.bind(globalThis) as FetchLike);
  }

  async decideNext(input: DjDecisionInput): Promise<DjDecision> {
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
              'You are Pi, the backend DJ brain for FreqRadio.',
              'Return only valid JSON with one radio decision.',
              'Use NetEase Cloud Music search phrases, not direct music URLs or app IDs.',
              'Allowed shapes:',
              '{"kind":"play_track","searchQuery":"...","djText":"...","quiet":false}',
              '{"kind":"control","action":"skip|quiet|favorite|pause|resume|random|previous|volume_up|volume_down","djText":"...","quiet":false}',
              '{"kind":"stay_idle","djText":"...","quiet":false}',
              'Keep djText short, natural, and Chinese unless the user asks otherwise.',
            ].join('\n'),
          },
          {
            role: 'user',
            content: JSON.stringify(toPromptPayload(input)),
          },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`MiMo DJ brain request failed with status ${response.status}`);
    }

    const payload = response.json
      ? await response.json()
      : JSON.parse(Buffer.from(await response.arrayBuffer()).toString('utf8'));
    const content = extractAssistantContent(payload);
    if (!content) {
      throw new Error('MiMo DJ brain response did not include assistant content');
    }

    const decision = parseDecision(content);
    if (!decision) {
      throw new Error('MiMo DJ brain response did not include a valid decision');
    }

    return decision;
  }

  async chooseTrack(input: DjTrackChoiceInput): Promise<DjTrackChoice> {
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
              'You choose one NetEase candidate track for FreqRadio.',
              'Return only valid JSON with this shape:',
              '{"originalId":"...","reason":"optional short reason"}',
              'The originalId must be one of the provided candidates.',
            ].join('\n'),
          },
          {
            role: 'user',
            content: JSON.stringify({
              ...toPromptPayload(input),
              candidates: input.candidates.map(summarizeTrackCandidate),
            }),
          },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`MiMo track choice request failed with status ${response.status}`);
    }

    const payload = response.json
      ? await response.json()
      : JSON.parse(Buffer.from(await response.arrayBuffer()).toString('utf8'));
    const content = extractAssistantContent(payload);
    if (!content) {
      throw new Error('MiMo track choice response did not include assistant content');
    }

    const choice = parseTrackChoice(content);
    if (!choice) {
      throw new Error('MiMo track choice response did not include a valid choice');
    }

    return choice;
  }
}

function toPromptPayload(input: DjDecisionInput): Record<string, unknown> {
  return {
    userRequest: input.requestText,
    action: input.action,
    context: input.context,
    currentTrack: input.currentTrack ? summarizeTrack(input.currentTrack) : undefined,
    recentTracks: input.recentTracks.slice(0, 5).map(summarizeTrack),
    tasteProfile: input.tasteProfile,
  };
}

function summarizeTrack(track: DjDecisionInput['currentTrack']): Record<string, unknown> | undefined {
  if (!track) return undefined;

  return {
    title: track.title,
    artist: track.artist,
    source: track.source,
  };
}

function summarizeTrackCandidate(track: DjTrackChoiceInput['candidates'][number]): Record<string, unknown> {
  return {
    originalId: track.originalId,
    title: track.title,
    artist: track.artist,
    source: track.source,
  };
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

function parseDecision(content: string): DjDecision | null {
  try {
    return toDecision(JSON.parse(stripJsonFences(content)));
  } catch {
    return null;
  }
}

function parseTrackChoice(content: string): DjTrackChoice | null {
  try {
    return toTrackChoice(JSON.parse(stripJsonFences(content)));
  } catch {
    return null;
  }
}

function stripJsonFences(content: string): string {
  const trimmed = content.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);

  return fenced ? fenced[1].trim() : trimmed;
}

function toDecision(value: unknown): DjDecision | null {
  if (!isRecord(value) || typeof value.djText !== 'string' || typeof value.quiet !== 'boolean') {
    return null;
  }

  const djText = value.djText.trim();
  if (!djText) {
    return null;
  }

  if (value.kind === 'play_track') {
    if (typeof value.searchQuery !== 'string' || !value.searchQuery.trim()) {
      return null;
    }

    return {
      kind: 'play_track',
      searchQuery: value.searchQuery.trim(),
      djText,
      source: 'llm',
      quiet: value.quiet,
    };
  }

  if (value.kind === 'control') {
    if (!isRadioAction(value.action)) {
      return null;
    }

    return {
      kind: 'control',
      action: value.action,
      djText,
      source: 'llm',
      quiet: value.quiet,
    };
  }

  if (value.kind === 'stay_idle') {
    return {
      kind: 'stay_idle',
      djText,
      source: 'llm',
      quiet: value.quiet,
    };
  }

  return null;
}

function toTrackChoice(value: unknown): DjTrackChoice | null {
  if (!isRecord(value) || typeof value.originalId !== 'string' || !value.originalId.trim()) {
    return null;
  }

  return {
    originalId: value.originalId.trim(),
    ...(typeof value.reason === 'string' && value.reason.trim()
      ? { reason: value.reason.trim() }
      : {}),
    source: 'llm',
  };
}

function isRadioAction(value: unknown): value is NonNullable<DjDecisionInput['action']> {
  return (
    value === 'random' ||
    value === 'skip' ||
    value === 'quiet' ||
    value === 'favorite' ||
    value === 'pause' ||
    value === 'resume' ||
    value === 'previous' ||
    value === 'volume_up' ||
    value === 'volume_down'
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
