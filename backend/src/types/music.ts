export type TrackSource = 'search' | 'daily' | 'playlist' | 'liked' | 'fallback';

export interface Track {
  title: string;
  artist: string;
  album?: string;
  encryptedId: string;
  originalId: string;
  playable: boolean;
  source: TrackSource;
  durationMs?: number;
  coverUrl?: string;
  url: string;
}

export interface Playlist {
  name: string;
  originalId: string;
  encryptedId?: string;
  trackCount?: number;
  coverUrl?: string;
  url: string;
}

export interface PlaybackState {
  playing: boolean;
  currentTrack?: Track;
  progress: number;
  volume?: number;
}

export interface NcmCliStatus {
  installed: boolean;
  configured: boolean;
  loggedIn: boolean;
  version?: string;
  message: string;
}

export interface CliCapability {
  command: string;
  available: boolean;
  help?: string;
}
