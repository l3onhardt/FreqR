import type { NcmCliStatus, PlaybackState, Track } from '../types/music.js';

type SetupReason = 'cli_missing' | 'cli_unconfigured' | 'cli_logged_out';

type Readiness =
  | {
      ready: true;
      message: string;
    }
  | {
      ready: false;
      reason: SetupReason;
      message: string;
    };

interface CliPort {
  getStatus(): Promise<NcmCliStatus>;
  searchSongs(keyword: string, userInput: string): Promise<Track[]>;
  getDailyRecommendations?(limit?: number): Promise<Track[]>;
  playSong?(track: Pick<Track, 'encryptedId' | 'originalId'>): Promise<void>;
  addToQueue?(track: Pick<Track, 'encryptedId' | 'originalId'>): Promise<void>;
  pause?(): Promise<void>;
  resume?(): Promise<void>;
  previous?(): Promise<void>;
  setVolume?(level: number): Promise<void>;
  favorite?(track: Pick<Track, 'encryptedId' | 'originalId'>): Promise<void>;
  getPlaybackState?(): Promise<PlaybackState>;
}

interface FailedTrackStore {
  isSuppressed(track: Track): boolean | Promise<boolean>;
}

interface MusicSkillOptions {
  failedTrackStore?: FailedTrackStore;
}

export class MusicSkillService {
  constructor(
    private readonly cli: CliPort,
    private readonly options: MusicSkillOptions = {}
  ) {}

  async ensureReady(): Promise<Readiness> {
    const status = await this.cli.getStatus();

    if (!status.installed) {
      return { ready: false, reason: 'cli_missing', message: status.message };
    }

    if (!status.configured) {
      return { ready: false, reason: 'cli_unconfigured', message: status.message };
    }

    if (!status.loggedIn) {
      return { ready: false, reason: 'cli_logged_out', message: status.message };
    }

    return { ready: true, message: status.message };
  }

  async searchPlayable(keyword: string, userInput: string): Promise<Track[]> {
    const tracks = await this.cli.searchSongs(keyword, userInput);

    return this.filterPlayable(tracks);
  }

  async getDailyQueue(limit = 10): Promise<Track[]> {
    const tracks = this.cli.getDailyRecommendations
      ? await this.cli.getDailyRecommendations(limit)
      : [];

    return this.filterPlayable(tracks);
  }

  async playTrack(track: Track): Promise<void> {
    if (this.cli.playSong) {
      await this.cli.playSong(track);
    }
  }

  async addToQueue(track: Track): Promise<void> {
    if (this.cli.addToQueue) {
      await this.cli.addToQueue(track);
    }
  }

  async pausePlayback(): Promise<void> {
    if (this.cli.pause) {
      await this.cli.pause();
    }
  }

  async resumePlayback(): Promise<void> {
    if (this.cli.resume) {
      await this.cli.resume();
    }
  }

  async previousPlayback(): Promise<void> {
    if (this.cli.previous) {
      await this.cli.previous();
    }
  }

  async adjustVolume(delta: number): Promise<void> {
    if (!this.cli.setVolume) {
      return;
    }

    const state = this.cli.getPlaybackState
      ? await this.cli.getPlaybackState()
      : { playing: false, progress: 0, volume: 70 };
    const currentVolume = typeof state.volume === 'number' ? state.volume : 70;

    await this.cli.setVolume(clampVolume(currentVolume + delta));
  }

  async favoriteTrack(track: Track): Promise<void> {
    if (this.cli.favorite) {
      await this.cli.favorite(track);
    }
  }

  async fallbackForFailedTrack(track: Track): Promise<Track | null> {
    const candidates = await this.searchPlayable(track.artist, `替换不可播放歌曲：${track.title}`);

    return candidates[0] ?? null;
  }

  async getPlaybackState(): Promise<PlaybackState> {
    if (this.cli.getPlaybackState) {
      return this.cli.getPlaybackState();
    }

    return { playing: false, progress: 0 };
  }

  private async filterPlayable(tracks: Track[]): Promise<Track[]> {
    const result: Track[] = [];

    for (const track of tracks) {
      const suppressed = this.options.failedTrackStore
        ? await this.options.failedTrackStore.isSuppressed(track)
        : false;

      if (track.playable && !suppressed) {
        result.push(track);
      }
    }

    return result;
  }
}

function clampVolume(level: number): number {
  if (!Number.isFinite(level)) {
    return 70;
  }

  return Math.min(100, Math.max(0, Math.round(level)));
}
