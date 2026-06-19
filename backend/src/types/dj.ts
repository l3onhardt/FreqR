import type { ContextSnapshot } from './context.js';
import type { Track } from './music.js';
import type { RadioAction } from './radio.js';

export interface DjDecisionInput {
  userId: string;
  requestText?: string;
  action?: RadioAction;
  context: ContextSnapshot;
  tasteProfile?: unknown;
  currentTrack?: Track;
  recentTracks: Track[];
}

export type DjDecision =
  | { kind: 'play_track'; djText: string; searchQuery: string; quiet: boolean }
  | { kind: 'control'; action: RadioAction; djText: string; quiet: boolean }
  | { kind: 'stay_idle'; djText: string; quiet: boolean };

export interface DjBrain {
  decideNext(input: DjDecisionInput): Promise<DjDecision>;
}
