import type { ContextSnapshot } from './context.js';
import type { Track } from './music.js';
import type { RadioAction } from './radio.js';

export type DjDecisionSource = 'llm' | 'fallback';

export interface DjDecisionInput {
  userId: string;
  requestText?: string;
  action?: RadioAction;
  context: ContextSnapshot;
  tasteProfile?: unknown;
  currentTrack?: Track;
  recentTracks: Track[];
}

export interface DjTrackChoiceInput extends DjDecisionInput {
  candidates: Track[];
}

export interface DjTrackChoice {
  originalId: string;
  reason?: string;
  source: DjDecisionSource;
}

type DjDecisionBase = {
  djText: string;
  quiet: boolean;
  source: DjDecisionSource;
};

export type DjDecision =
  | (DjDecisionBase & { kind: 'play_track'; searchQuery: string })
  | (DjDecisionBase & { kind: 'control'; action: RadioAction })
  | (DjDecisionBase & { kind: 'stay_idle' });

export interface DjBrain {
  decideNext(input: DjDecisionInput): Promise<DjDecision>;
  chooseTrack?(input: DjTrackChoiceInput): Promise<DjTrackChoice>;
}
