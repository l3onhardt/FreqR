import type { Track } from './music.js';

export type RadioSessionStatus = 'idle' | 'playing' | 'paused' | 'setup_required' | 'ended';
export type RadioMode = 'daily' | 'request' | 'autopilot';
export type RadioAction =
  | 'random'
  | 'skip'
  | 'quiet'
  | 'favorite'
  | 'pause'
  | 'resume'
  | 'previous'
  | 'volume_up'
  | 'volume_down';
export type DjSpeechSource = 'llm' | 'fallback';

export interface RadioSessionSnapshot {
  id: string;
  userId: string;
  status: RadioSessionStatus;
  mode: RadioMode;
  mood?: string;
  quiet: boolean;
  currentTrack?: Track;
  queue: Track[];
  startedAt: string;
  lastActiveAt: string;
}

export type RadioEvent =
  | { type: 'setup_required'; reason: 'cli_missing' | 'cli_unconfigured' | 'cli_logged_out'; message: string }
  | { type: 'session_snapshot'; session: RadioSessionSnapshot }
  | { type: 'dj_speak'; text: string; audioUrl?: string; durationSeconds?: number; source?: DjSpeechSource }
  | { type: 'play_song'; track: Track; queue: Track[] }
  | { type: 'queue_updated'; queue: Track[] }
  | { type: 'distill_progress'; progress: number; message: string }
  | { type: 'distill_complete'; profile: unknown }
  | { type: 'error'; code: string; message: string; recoverable: boolean }
  | { type: 'pong'; timestamp: number };

export type ServerRadioEvent = RadioEvent;

export type ClientRadioEvent =
  | { type: 'user_request'; text: string; timestamp: number }
  | {
      type: 'playback_status';
      playing: boolean;
      progress: number;
      currentTrackId?: string;
      volume: number;
      timestamp: number;
    }
  | { type: 'quick_action'; action: RadioAction; timestamp: number }
  | { type: 'ping'; timestamp: number };
