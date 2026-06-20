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
}

export class TtsService {
  constructor(private readonly options: TtsServiceOptions = {}) {}

  async speak(text: string): Promise<TtsResult> {
    if (!this.options.provider) {
      return textOnly(text);
    }

    try {
      const result = await callProvider(this.options.provider, text);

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
