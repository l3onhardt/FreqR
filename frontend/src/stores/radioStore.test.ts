import { describe, it, expect, beforeEach } from 'vitest';
import { useRadioStore } from './radioStore';
import type { RadioSession, Track } from '../services/types';

describe('radioStore', () => {
  beforeEach(() => {
    // Reset store state before each test
    const store = useRadioStore.getState();
    store.setSession(null);
    store.updateDJMessage('', undefined);
    store.playTrack(null);
    store.updateQueue([]);
    store.setPlaying(false);
    store.setProgress(0);
    store.setConnectionState('idle');
    store.setSetupRequired(null);
    store.setLastError(null);
  });

  describe('initial state', () => {
    it('should have correct initial state', () => {
      const state = useRadioStore.getState();

      expect(state.session).toBeNull();
      expect(state.djMessage).toBe('');
      expect(state.djAudioUrl).toBeNull();
      expect(state.currentTrack).toBeNull();
      expect(state.queue).toEqual([]);
      expect(state.isPlaying).toBe(false);
      expect(state.progress).toBe(0);
      expect(state.connectionState).toBe('idle');
      expect(state.setupRequired).toBeNull();
      expect(state.lastError).toBeNull();
    });
  });

  describe('setSession', () => {
    it('should update session', () => {
      const mockSession: RadioSession = {
        id: 'session-123',
        userId: 'user-456',
        status: 'idle',
        mode: 'daily',
        quiet: false,
        queue: [],
        startedAt: '2026-06-20T10:00:00Z',
        lastActiveAt: '2026-06-20T10:00:00Z',
      };

      useRadioStore.getState().setSession(mockSession);

      const state = useRadioStore.getState();
      expect(state.session).toEqual(mockSession);
      expect(state.session?.id).toBe('session-123');
      expect(state.session?.mode).toBe('daily');
    });

    it('should set session to null', () => {
      const mockSession: RadioSession = {
        id: 'session-123',
        userId: 'user-456',
        status: 'idle',
        mode: 'daily',
        quiet: false,
        queue: [],
        startedAt: '2026-06-20T10:00:00Z',
        lastActiveAt: '2026-06-20T10:00:00Z',
      };

      useRadioStore.getState().setSession(mockSession);
      expect(useRadioStore.getState().session).not.toBeNull();

      useRadioStore.getState().setSession(null);
      expect(useRadioStore.getState().session).toBeNull();
    });
  });

  describe('updateDJMessage', () => {
    it('should update message and audioUrl', () => {
      const message = 'Hey, check out this song!';
      const audioUrl = 'https://example.com/dj-audio.mp3';

      useRadioStore.getState().updateDJMessage(message, audioUrl, 'llm');

      const state = useRadioStore.getState();
      expect(state.djMessage).toBe(message);
      expect(state.djAudioUrl).toBe(audioUrl);
      expect(state.djSource).toBe('llm');
    });

    it('should update message without audioUrl', () => {
      const message = 'Welcome to FreqRadio!';

      useRadioStore.getState().updateDJMessage(message);

      const state = useRadioStore.getState();
      expect(state.djMessage).toBe(message);
      expect(state.djAudioUrl).toBeNull();
    });

    it('should set audioUrl to null when undefined is passed', () => {
      useRadioStore.getState().updateDJMessage('First message', 'https://example.com/audio1.mp3');
      expect(useRadioStore.getState().djAudioUrl).toBe('https://example.com/audio1.mp3');

      useRadioStore.getState().updateDJMessage('Second message', undefined);
      expect(useRadioStore.getState().djMessage).toBe('Second message');
      expect(useRadioStore.getState().djAudioUrl).toBeNull();
    });
  });

  describe('playTrack', () => {
    it('should update currentTrack, set isPlaying to true, and reset progress', () => {
      const mockTrack: Track = {
        title: 'Neon Dreams',
        artist: 'Synthwave Artist',
        album: 'Retro Future',
        encryptedId: 'enc-123',
        originalId: 'orig-123',
        playable: true,
        source: 'search',
        durationMs: 240000,
        coverUrl: 'https://example.com/cover.jpg',
        url: 'https://example.com/track.mp3',
      };

      // Set some initial state
      useRadioStore.getState().setPlaying(false);
      useRadioStore.getState().setProgress(0.5);

      useRadioStore.getState().playTrack(mockTrack);

      const state = useRadioStore.getState();
      expect(state.currentTrack).toEqual(mockTrack);
      expect(state.isPlaying).toBe(true);
      expect(state.progress).toBe(0);
    });

    it('should handle null track', () => {
      const mockTrack: Track = {
        title: 'Test Track',
        artist: 'Test Artist',
        encryptedId: 'enc-456',
        originalId: 'orig-456',
        playable: true,
        source: 'daily',
        url: 'https://example.com/test.mp3',
      };

      useRadioStore.getState().playTrack(mockTrack);
      expect(useRadioStore.getState().currentTrack).not.toBeNull();

      useRadioStore.getState().playTrack(null);
      const state = useRadioStore.getState();
      expect(state.currentTrack).toBeNull();
      expect(state.isPlaying).toBe(true); // Still set to true from playTrack call
      expect(state.progress).toBe(0); // Still reset to 0
    });
  });

  describe('updateQueue', () => {
    it('should update queue with tracks', () => {
      const mockQueue: Track[] = [
        {
          title: 'Track 1',
          artist: 'Artist 1',
          encryptedId: 'enc-1',
          originalId: 'orig-1',
          playable: true,
          source: 'daily',
          url: 'https://example.com/track1.mp3',
        },
        {
          title: 'Track 2',
          artist: 'Artist 2',
          encryptedId: 'enc-2',
          originalId: 'orig-2',
          playable: true,
          source: 'search',
          url: 'https://example.com/track2.mp3',
        },
      ];

      useRadioStore.getState().updateQueue(mockQueue);

      const state = useRadioStore.getState();
      expect(state.queue).toEqual(mockQueue);
      expect(state.queue).toHaveLength(2);
      expect(state.queue[0].title).toBe('Track 1');
      expect(state.queue[1].title).toBe('Track 2');
    });

    it('should update queue to empty array', () => {
      const mockQueue: Track[] = [
        {
          title: 'Track 1',
          artist: 'Artist 1',
          encryptedId: 'enc-1',
          originalId: 'orig-1',
          playable: true,
          source: 'daily',
          url: 'https://example.com/track1.mp3',
        },
      ];

      useRadioStore.getState().updateQueue(mockQueue);
      expect(useRadioStore.getState().queue).toHaveLength(1);

      useRadioStore.getState().updateQueue([]);
      expect(useRadioStore.getState().queue).toEqual([]);
      expect(useRadioStore.getState().queue).toHaveLength(0);
    });
  });

  describe('setPlaying', () => {
    it('should toggle play state', () => {
      expect(useRadioStore.getState().isPlaying).toBe(false);

      useRadioStore.getState().setPlaying(true);
      expect(useRadioStore.getState().isPlaying).toBe(true);

      useRadioStore.getState().setPlaying(false);
      expect(useRadioStore.getState().isPlaying).toBe(false);
    });
  });

  describe('setProgress', () => {
    it('should update progress value', () => {
      expect(useRadioStore.getState().progress).toBe(0);

      useRadioStore.getState().setProgress(0.25);
      expect(useRadioStore.getState().progress).toBe(0.25);

      useRadioStore.getState().setProgress(0.75);
      expect(useRadioStore.getState().progress).toBe(0.75);

      useRadioStore.getState().setProgress(1.0);
      expect(useRadioStore.getState().progress).toBe(1.0);
    });

    it('should handle progress boundary values', () => {
      useRadioStore.getState().setProgress(0);
      expect(useRadioStore.getState().progress).toBe(0);

      useRadioStore.getState().setProgress(1);
      expect(useRadioStore.getState().progress).toBe(1);
    });
  });

  describe('status state', () => {
    it('tracks connection state', () => {
      useRadioStore.getState().setConnectionState('connecting');
      expect(useRadioStore.getState().connectionState).toBe('connecting');

      useRadioStore.getState().setConnectionState('connected');
      expect(useRadioStore.getState().connectionState).toBe('connected');
    });

    it('tracks setup-required and radio errors', () => {
      useRadioStore.getState().setSetupRequired({
        reason: 'cli_logged_out',
        message: 'Run ncm-cli login on this host.',
      });
      useRadioStore.getState().setLastError({
        code: 'cli_command_failed',
        message: 'ncm-cli command failed.',
        recoverable: true,
      });

      expect(useRadioStore.getState().setupRequired).toEqual({
        reason: 'cli_logged_out',
        message: 'Run ncm-cli login on this host.',
      });
      expect(useRadioStore.getState().lastError).toEqual({
        code: 'cli_command_failed',
        message: 'ncm-cli command failed.',
        recoverable: true,
      });
    });

    it('clears setup-required and stale errors when playback starts', () => {
      const mockTrack: Track = {
        title: 'Track 1',
        artist: 'Artist 1',
        encryptedId: 'enc-1',
        originalId: 'orig-1',
        playable: true,
        source: 'daily',
        url: 'https://music.163.com/#/song?id=orig-1',
      };

      useRadioStore.getState().setSetupRequired({
        reason: 'cli_logged_out',
        message: 'Run ncm-cli login on this host.',
      });
      useRadioStore.getState().setLastError({
        code: 'cli_command_failed',
        message: 'ncm-cli command failed.',
        recoverable: true,
      });

      useRadioStore.getState().playTrack(mockTrack);

      expect(useRadioStore.getState().setupRequired).toBeNull();
      expect(useRadioStore.getState().lastError).toBeNull();
    });
  });
});
