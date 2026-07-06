import type {
  DjBrain,
  DjDecision,
  DjDecisionInput,
  DjTrackChoice,
  DjTrackChoiceInput,
} from '../types/dj.js';

export class FallbackDjBrain implements DjBrain {
  async decideNext(input: DjDecisionInput): Promise<DjDecision> {
    if (input.action) {
      return {
        kind: 'control',
        action: input.action,
        djText: input.action === 'skip' ? '好，我给你切下一首。' : '收到。',
        source: 'fallback',
        quiet: input.action === 'quiet',
      };
    }

    if (input.requestText) {
      return {
        kind: 'play_track',
        searchQuery: input.requestText,
        djText: `收到，我按「${input.requestText}」这个方向来接一首。`,
        source: 'fallback',
        quiet: false,
      };
    }

    return {
      kind: 'play_track',
      searchQuery: `${input.context.timeOfDay} daily recommendation`,
      djText: '我先按现在的时间和你的日常推荐来开一首。',
      source: 'fallback',
      quiet: false,
    };
  }

  async chooseTrack(input: DjTrackChoiceInput): Promise<DjTrackChoice> {
    const first = input.candidates[0];
    if (!first) {
      throw new Error('No candidate tracks to choose from');
    }

    return {
      originalId: first.originalId,
      source: 'fallback',
    };
  }
}

export class PiDjBrain implements DjBrain {
  private readonly primary?: DjBrain;
  private readonly fallback: DjBrain;

  constructor(options: { primary?: DjBrain; fallback?: DjBrain } = {}) {
    this.primary = options.primary;
    this.fallback = options.fallback ?? new FallbackDjBrain();
  }

  async decideNext(input: DjDecisionInput): Promise<DjDecision> {
    if (this.primary) {
      try {
        return withDecisionSource(await this.primary.decideNext(input), 'llm');
      } catch {
        return this.fallback.decideNext(input);
      }
    }

    return this.fallback.decideNext(input);
  }

  async chooseTrack(input: DjTrackChoiceInput): Promise<DjTrackChoice> {
    if (this.primary?.chooseTrack) {
      try {
        return withChoiceSource(await this.primary.chooseTrack(input), 'llm');
      } catch {
        return this.fallback.chooseTrack!(input);
      }
    }

    return this.fallback.chooseTrack!(input);
  }
}

function withDecisionSource(decision: DjDecision, source: DjDecision['source']): DjDecision {
  return { ...decision, source: decision.source ?? source };
}

function withChoiceSource(choice: DjTrackChoice, source: DjTrackChoice['source']): DjTrackChoice {
  return { ...choice, source: choice.source ?? source };
}
