import type { TtsResult } from '../types/context.js';

type TtsProviderResult = Omit<TtsResult, 'text' | 'mode'> & {
  mode?: TtsResult['mode'];
};

type TtsProvider = (text: string) => Promise<TtsProviderResult>;
type TtsProviderObject = {
  synthesize(text: string): Promise<TtsProviderResult>;
};

interface TtsServiceOptions {
  provider?: TtsProvider | TtsProviderObject;
  timeoutMs?: number;
}

const DEFAULT_TTS_TIMEOUT_MS = 2500;

export class TtsService {
  constructor(private readonly options: TtsServiceOptions = {}) {}

  async speak(text: string): Promise<TtsResult> {
    if (!this.options.provider) {
      return textOnly(text);
    }

    try {
      const result = await withTimeout(
        callProvider(this.options.provider, text),
        this.options.timeoutMs ?? DEFAULT_TTS_TIMEOUT_MS
      );

      return {
        text,
        ...result,
        mode: result.audioUrl ? 'audio' : 'text_only',
      };
    } catch {
      return textOnly(text);
    }
  }
}

function textOnly(text: string): TtsResult {
  return { text, mode: 'text_only' };
}

function callProvider(
  provider: TtsProvider | TtsProviderObject,
  text: string
): Promise<TtsProviderResult> {
  if (typeof provider === 'function') {
    return provider(text);
  }

  return provider.synthesize(text);
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = globalThis.setTimeout(() => {
      reject(new Error('TTS provider timed out'));
    }, Math.max(1, timeoutMs));

    promise.then(
      (value) => {
        globalThis.clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        globalThis.clearTimeout(timer);
        reject(error);
      }
    );
  });
}
