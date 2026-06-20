import { create } from 'zustand';
import type { RadioSession, Track } from '../services/types';

interface RadioStore {
  session: RadioSession | null;
  djMessage: string;
  djAudioUrl: string | null;
  currentTrack: Track | null;
  queue: Track[];
  isPlaying: boolean;
  progress: number;

  setSession: (session: RadioSession | null) => void;
  updateDJMessage: (message: string, audioUrl?: string) => void;
  playTrack: (track: Track | null) => void;
  updateQueue: (queue: Track[]) => void;
  setPlaying: (playing: boolean) => void;
  setProgress: (progress: number) => void;
}

export const useRadioStore = create<RadioStore>((set) => ({
  session: null,
  djMessage: '',
  djAudioUrl: null,
  currentTrack: null,
  queue: [],
  isPlaying: false,
  progress: 0,

  setSession: (session) => set({ session }),

  updateDJMessage: (message, audioUrl) =>
    set({
      djMessage: message,
      djAudioUrl: audioUrl || null,
    }),

  playTrack: (track) =>
    set({
      currentTrack: track,
      isPlaying: true,
      progress: 0,
    }),

  updateQueue: (queue) => set({ queue }),

  setPlaying: (playing) => set({ isPlaying: playing }),

  setProgress: (progress) => set({ progress }),
}));
