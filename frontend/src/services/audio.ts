import { Howl } from 'howler';
import { useRadioStore } from '../stores/radioStore';

export class AudioPlayer {
  private musicHowl: Howl | null = null;
  private ttsHowl: Howl | null = null;
  private progressInterval: number | null = null;
  private isMusicDucked = false;

  /**
   * Play background music with fade in/out transition
   */
  playMusic(url: string): void {
    // Fade out and destroy existing music
    if (this.musicHowl) {
      this.musicHowl.fade(this.musicHowl.volume(), 0, 500);
      setTimeout(() => {
        this.musicHowl?.unload();
        this.musicHowl = null;
      }, 500);
    }

    // Create new music instance
    this.musicHowl = new Howl({
      src: [url],
      html5: true,
      volume: 0,
      onplay: () => {
        useRadioStore.getState().setPlaying(true);
        this.startProgressTracking();
      },
      onpause: () => {
        useRadioStore.getState().setPlaying(false);
        this.stopProgressTracking();
      },
      onend: () => {
        useRadioStore.getState().setPlaying(false);
        this.stopProgressTracking();
      },
      onloaderror: (_id, error) => {
        console.error('Music load error:', error);
        useRadioStore.getState().setPlaying(false);
      },
      onplayerror: (_id, error) => {
        console.error('Music play error:', error);
        useRadioStore.getState().setPlaying(false);
      },
    });

    // Fade in and play
    this.musicHowl.play();
    this.musicHowl.fade(0, this.isMusicDucked ? 0.3 : 1.0, 500);
  }

  /**
   * Play TTS audio, ducking music volume during playback
   */
  playTTS(url: string, onEnd?: () => void): void {
    // Stop any existing TTS
    if (this.ttsHowl) {
      this.ttsHowl.unload();
      this.ttsHowl = null;
    }

    // Duck music volume
    if (this.musicHowl && this.musicHowl.playing()) {
      this.isMusicDucked = true;
      this.musicHowl.fade(this.musicHowl.volume(), 0.3, 300);
    }

    // Create and play TTS
    this.ttsHowl = new Howl({
      src: [url],
      html5: true,
      volume: 1.0,
      onend: () => {
        // Restore music volume
        if (this.musicHowl && this.musicHowl.playing()) {
          this.isMusicDucked = false;
          this.musicHowl.fade(this.musicHowl.volume(), 1.0, 300);
        }

        // Cleanup TTS
        this.ttsHowl?.unload();
        this.ttsHowl = null;

        // Call user callback
        onEnd?.();
      },
      onloaderror: (_id, error) => {
        console.error('TTS load error:', error);
        // Restore music volume on error
        if (this.musicHowl && this.musicHowl.playing()) {
          this.isMusicDucked = false;
          this.musicHowl.fade(this.musicHowl.volume(), 1.0, 300);
        }
        onEnd?.();
      },
      onplayerror: (_id, error) => {
        console.error('TTS play error:', error);
        // Restore music volume on error
        if (this.musicHowl && this.musicHowl.playing()) {
          this.isMusicDucked = false;
          this.musicHowl.fade(this.musicHowl.volume(), 1.0, 300);
        }
        onEnd?.();
      },
    });

    this.ttsHowl.play();
  }

  /**
   * Pause music playback
   */
  pause(): void {
    if (this.musicHowl && this.musicHowl.playing()) {
      this.musicHowl.pause();
    }
  }

  /**
   * Resume music playback
   */
  resume(): void {
    if (this.musicHowl && !this.musicHowl.playing()) {
      this.musicHowl.play();
    }
  }

  /**
   * Start tracking playback progress (updates store every 1s)
   */
  private startProgressTracking(): void {
    this.stopProgressTracking();

    this.progressInterval = window.setInterval(() => {
      if (this.musicHowl && this.musicHowl.playing()) {
        const seek = this.musicHowl.seek() as number;
        const duration = this.musicHowl.duration();

        if (duration > 0) {
          const progress = (seek / duration) * 100;
          useRadioStore.getState().setProgress(progress);
        }
      }
    }, 1000);
  }

  /**
   * Stop tracking playback progress
   */
  private stopProgressTracking(): void {
    if (this.progressInterval !== null) {
      clearInterval(this.progressInterval);
      this.progressInterval = null;
    }
  }

  /**
   * Cleanup all audio resources
   */
  destroy(): void {
    this.stopProgressTracking();

    if (this.musicHowl) {
      this.musicHowl.unload();
      this.musicHowl = null;
    }

    if (this.ttsHowl) {
      this.ttsHowl.unload();
      this.ttsHowl = null;
    }

    this.isMusicDucked = false;
  }
}

// Export singleton instance
export const audioPlayer = new AudioPlayer();
