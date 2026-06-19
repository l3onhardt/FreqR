import type { CliCapability } from '../types/music.js';
import type { NcmCliStatus, NcmTrack } from './ncm-cli.service.js';

export interface NcmMusicPort {
  getStatus(): Promise<NcmCliStatus>;
  getCapabilities?(): Promise<CliCapability[]>;
  getDailyRecommendations?(limit?: number): Promise<NcmTrack[]>;
  searchSongs?(keyword: string, userInput: string): Promise<NcmTrack[]>;
  playSong(song: Pick<NcmTrack, 'encryptedId' | 'originalId'>): Promise<void>;
}

export interface StartRadioSessionInput {
  userId: string;
  mood?: string;
  userRequest?: string;
  source?: 'daily' | 'request';
}

export type RadioEvent =
  | {
      type: 'setup_required';
      message: string;
    }
  | {
      type: 'dj_speak';
      text: string;
    }
  | {
      type: 'track_started';
      track: NcmTrack;
    };

export interface RadioSessionResult {
  userId: string;
  status: 'playing' | 'setup_required' | 'empty';
  nowPlaying?: NcmTrack;
  events: RadioEvent[];
}

interface RadioDjServiceOptions {
  music: NcmMusicPort;
}

export class RadioDjService {
  private readonly music: NcmMusicPort;

  constructor(options: RadioDjServiceOptions) {
    this.music = options.music;
  }

  async startSession(input: StartRadioSessionInput): Promise<RadioSessionResult> {
    const status = await this.music.getStatus();

    if (!status.installed || !status.configured || !status.loggedIn) {
      return {
        userId: input.userId,
        status: 'setup_required',
        events: [
          {
            type: 'setup_required',
            message: status.message,
          },
        ],
      };
    }

    const tracks = await this.findTracks(input);
    const nextTrack = tracks.find((track) => track.playable);

    if (!nextTrack) {
      return {
        userId: input.userId,
        status: 'empty',
        events: [
          {
            type: 'dj_speak',
            text: '今天先没找到能直接播放的歌，我再换个方向找找。',
          },
        ],
      };
    }

    await this.music.playSong({
      encryptedId: nextTrack.encryptedId,
      originalId: nextTrack.originalId,
    });

    return {
      userId: input.userId,
      status: 'playing',
      nowPlaying: nextTrack,
      events: [
        {
          type: 'dj_speak',
          text: this.createIntro(input, nextTrack),
        },
        {
          type: 'track_started',
          track: nextTrack,
        },
      ],
    };
  }

  private async findTracks(input: StartRadioSessionInput): Promise<NcmTrack[]> {
    if (input.source === 'request' || input.userRequest) {
      if (!this.music.searchSongs) {
        return [];
      }

      const keyword = input.userRequest ?? input.mood ?? '每日推荐';
      return this.music.searchSongs(keyword, `用户点歌：${keyword}`);
    }

    if (!this.music.getDailyRecommendations) {
      return [];
    }

    return this.music.getDailyRecommendations(10);
  }

  private createIntro(input: StartRadioSessionInput, track: NcmTrack): string {
    if (input.userRequest) {
      return `收到，你刚说「${input.userRequest}」。我先放 ${track.artist} 的 ${track.title}。`;
    }

    const mood = input.mood ?? '现在';
    return `${mood}这一段，我先给你开一首 ${track.artist} 的 ${track.title}。`;
  }
}
