import { create } from 'zustand';
import type { DjSource, RadioSession, ServerRadioEvent, Track } from '../services/types';

export type RadioConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';

export type RadioSetupRequired = Pick<
  Extract<ServerRadioEvent, { type: 'setup_required' }>,
  'reason' | 'message'
>;

export type RadioErrorState = Pick<
  Extract<ServerRadioEvent, { type: 'error' }>,
  'code' | 'message' | 'recoverable'
>;

interface RadioStore {
  session: RadioSession | null;
  djMessage: string;
  djAudioUrl: string | null;
  djSource: DjSource | null;
  currentTrack: Track | null;
  queue: Track[];
  isPlaying: boolean;
  progress: number;
  connectionState: RadioConnectionState;
  setupRequired: RadioSetupRequired | null;
  lastError: RadioErrorState | null;

  setSession: (session: RadioSession | null) => void;
  updateDJMessage: (message: string, audioUrl?: string, source?: DjSource) => void;
  playTrack: (track: Track | null) => void;
  updateQueue: (queue: Track[]) => void;
  setPlaying: (playing: boolean) => void;
  setProgress: (progress: number) => void;
  setConnectionState: (connectionState: RadioConnectionState) => void;
  setSetupRequired: (setupRequired: RadioSetupRequired | null) => void;
  setLastError: (lastError: RadioErrorState | null) => void;
}

export const useRadioStore = create<RadioStore>((set) => ({
  session: null,
  djMessage: '',
  djAudioUrl: null,
  djSource: null,
  currentTrack: null,
  queue: [],
  isPlaying: false,
  progress: 0,
  connectionState: 'idle',
  setupRequired: null,
  lastError: null,

  setSession: (session) => set({ session }),

  updateDJMessage: (message, audioUrl, source) =>
    set({
      djMessage: message,
      djAudioUrl: audioUrl || null,
      djSource: source ?? null,
    }),

  playTrack: (track) =>
    set({
      currentTrack: track,
      isPlaying: true,
      progress: 0,
      ...(track ? { setupRequired: null, lastError: null } : {}),
    }),

  updateQueue: (queue) => set({ queue }),

  setPlaying: (playing) => set({ isPlaying: playing }),

  setProgress: (progress) => set({ progress }),

  setConnectionState: (connectionState) => set({ connectionState }),

  setSetupRequired: (setupRequired) => set({ setupRequired }),

  setLastError: (lastError) => set({ lastError }),
}));
