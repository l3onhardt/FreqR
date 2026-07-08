// 用户类型
export interface User {
  id: string;
  username: string;
  email: string;
}

// 音轨类型
export interface Track {
  title: string;
  artist: string;
  album?: string;
  encryptedId: string;
  originalId: string;
  playable: boolean;
  source: 'search' | 'daily' | 'playlist' | 'liked' | 'fallback';
  durationMs?: number;
  coverUrl?: string;
  url: string;
}

// 电台会话类型
export interface RadioSession {
  id: string;
  userId: string;
  status: 'idle' | 'playing' | 'paused' | 'setup_required' | 'ended';
  mode: 'daily' | 'request' | 'autopilot';
  mood?: string;
  quiet: boolean;
  currentTrack?: Track;
  queue: Track[];
  startedAt: string;
  lastActiveAt: string;
}

export type RadioQuickAction =
  | 'random'
  | 'skip'
  | 'quiet'
  | 'favorite'
  | 'pause'
  | 'resume'
  | 'previous'
  | 'volume_up'
  | 'volume_down';

// 服务端事件类型
export type DjSource = 'llm' | 'fallback';

export type ServerRadioEvent =
  | { type: 'setup_required'; reason: 'cli_missing' | 'cli_unconfigured' | 'cli_logged_out'; message: string }
  | { type: 'session_snapshot'; session: RadioSession }
  | { type: 'dj_speak'; text: string; audioUrl?: string; durationSeconds?: number; source?: DjSource }
  | { type: 'play_song'; track: Track; queue: Track[] }
  | { type: 'queue_updated'; queue: Track[] }
  | { type: 'distill_progress'; progress: number; message: string }
  | { type: 'distill_complete'; profile: unknown }
  | { type: 'error'; code: string; message: string; recoverable: boolean }
  | { type: 'pong'; timestamp: number };

// 客户端事件类型
export type ClientRadioEvent =
  | { type: 'user_request'; text: string; timestamp: number }
  | { type: 'playback_status'; playing: boolean; progress: number; currentTrackId?: string; volume: number; timestamp: number }
  | { type: 'quick_action'; action: RadioQuickAction; timestamp: number }
  | { type: 'ping'; timestamp: number };

// ncm-cli 状态类型
export interface NcmCliStatus {
  installed: boolean;
  configured: boolean;
  loggedIn: boolean;
  version?: string;
  message: string;
}

// API 响应类型
export interface ApiResponse<T> {
  data?: T;
  error?: string;
  message?: string;
}
