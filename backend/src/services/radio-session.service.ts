import type { RadioRepository } from '../repositories/radio.repository.js';
import type { DjBrain } from '../types/dj.js';
import type { ContextSnapshot } from '../types/context.js';
import type { Track } from '../types/music.js';
import type {
  ClientRadioEvent,
  RadioMode,
  RadioSessionSnapshot,
  ServerRadioEvent,
} from '../types/radio.js';
import type { MusicSkillService } from './music-skill.service.js';

interface CreateInput {
  userId: string;
  mode: RadioMode;
  mood?: string;
}

type QuickActionEvent = Extract<ClientRadioEvent, { type: 'quick_action' }>;
type PlaybackStatusEvent = Extract<ClientRadioEvent, { type: 'playback_status' }>;
type PlaybackTrigger = 'user_request' | 'progress';

interface PlayHistoryContext extends Record<string, unknown> {
  trigger: PlaybackTrigger;
  djText: string;
}

const NEXT_TRACK_PROGRESS_THRESHOLD = 0.85;

export class RadioSessionService {
  private readonly progressHandledSessions = new Set<string>();

  constructor(
    private readonly repo: RadioRepository,
    private readonly music: MusicSkillService,
    private readonly brain: DjBrain
  ) {}

  async createOrResume(input: CreateInput): Promise<{ events: ServerRadioEvent[] }> {
    const session =
      (await this.repo.findActiveSession(input.userId)) ?? (await this.repo.createSession(input));
    const event: ServerRadioEvent = { type: 'session_snapshot', session };

    await this.repo.appendEvent(session.id, event);

    return { events: [event] };
  }

  async getSnapshot(sessionId: string): Promise<RadioSessionSnapshot | null> {
    return this.repo.getSessionSnapshot(sessionId);
  }

  async handleUserRequest(
    sessionId: string,
    userId: string,
    text: string
  ): Promise<{ events: ServerRadioEvent[] }> {
    const ready = await this.music.ensureReady();
    if (!ready.ready) {
      return this.appendSetupRequired(sessionId, ready.reason, ready.message);
    }

    const decision = await this.brain.decideNext({
      userId,
      requestText: text,
      context: createContextSnapshot(),
      recentTracks: [],
    });

    if (decision.kind !== 'play_track') {
      const event: ServerRadioEvent = { type: 'dj_speak', text: decision.djText };
      await this.repo.touchSession(sessionId);
      await this.repo.appendEvent(sessionId, event);

      return { events: [event] };
    }

    const tracks = await this.music.searchPlayable(decision.searchQuery, `用户点歌：${text}`);

    return this.playFirstTrack(sessionId, decision.djText, tracks, {
      trigger: 'user_request',
      djText: decision.djText,
    });
  }

  async handleAction(
    sessionId: string,
    userId: string,
    action: QuickActionEvent
  ): Promise<{ events: ServerRadioEvent[] }> {
    const decision = await this.brain.decideNext({
      userId,
      action: action.action,
      context: createContextSnapshot(),
      recentTracks: [],
    });

    switch (action.action) {
      case 'skip':
      case 'random': {
        const snapshot = await this.repo.getSessionSnapshot(sessionId);
        const tracks =
          action.action === 'skip' && snapshot && snapshot.queue.length > 0
            ? snapshot.queue
            : await this.music.getDailyQueue(5);

        return this.playFirstTrack(sessionId, decision.djText, tracks, {
          trigger: 'user_request',
          djText: decision.djText,
        });
      }
      case 'pause': {
        await this.music.pausePlayback();
        return this.appendControlEvent(sessionId, decision.djText, { status: 'paused' });
      }
      case 'resume': {
        await this.music.resumePlayback();
        return this.appendControlEvent(sessionId, decision.djText, { status: 'playing' });
      }
      case 'quiet': {
        await this.repo.setQuietMode(sessionId, userId, true);
        return this.appendControlEvent(sessionId, decision.djText);
      }
      case 'favorite': {
        const snapshot = await this.repo.getSessionSnapshot(sessionId);
        if (snapshot?.currentTrack) {
          await this.music.favoriteTrack(snapshot.currentTrack);
        }

        return this.appendControlEvent(sessionId, decision.djText);
      }
    }
  }

  async handleProgress(
    sessionId: string,
    _userId: string,
    status: PlaybackStatusEvent
  ): Promise<{ events: ServerRadioEvent[] }> {
    if (!status.playing || status.progress < NEXT_TRACK_PROGRESS_THRESHOLD) {
      this.progressHandledSessions.delete(sessionId);
      await this.repo.touchSession(sessionId, { status: status.playing ? 'playing' : 'paused' });
      return { events: [] };
    }

    await this.repo.touchSession(sessionId, { status: 'playing' });

    if (this.progressHandledSessions.has(sessionId)) {
      return { events: [] };
    }

    this.progressHandledSessions.add(sessionId);

    try {
      const snapshot = await this.repo.getSessionSnapshot(sessionId);
      const tracks = snapshot && snapshot.queue.length > 0 ? snapshot.queue : await this.music.getDailyQueue(5);
      const djText = '下一首来了。';

      return this.playFirstTrack(sessionId, djText, tracks, {
        trigger: 'progress',
        djText,
      });
    } catch (error) {
      this.progressHandledSessions.delete(sessionId);
      throw error;
    }
  }

  private async appendSetupRequired(
    sessionId: string,
    reason: 'cli_missing' | 'cli_unconfigured' | 'cli_logged_out',
    message: string
  ): Promise<{ events: ServerRadioEvent[] }> {
    const event: ServerRadioEvent = { type: 'setup_required', reason, message };
    await this.repo.updateSessionState(sessionId, { status: 'setup_required' });
    await this.repo.appendEvent(sessionId, event);

    return { events: [event] };
  }

  private async appendControlEvent(
    sessionId: string,
    text: string,
    state?: { status: 'playing' | 'paused' }
  ): Promise<{ events: ServerRadioEvent[] }> {
    if (state) {
      await this.repo.updateSessionState(sessionId, state);
    } else {
      await this.repo.touchSession(sessionId);
    }

    const event: ServerRadioEvent = { type: 'dj_speak', text };
    await this.repo.appendEvent(sessionId, event);

    return { events: [event] };
  }

  private async playFirstTrack(
    sessionId: string,
    text: string,
    tracks: Track[],
    historyContext: PlayHistoryContext
  ): Promise<{ events: ServerRadioEvent[] }> {
    const track = tracks[0];
    if (!track) {
      const event: ServerRadioEvent = {
        type: 'error',
        code: 'no_track',
        message: 'No playable track found',
        recoverable: true,
      };
      await this.repo.touchSession(sessionId);
      await this.repo.appendEvent(sessionId, event);

      return { events: [event] };
    }

    const queue = tracks.slice(1);

    await this.music.playTrack(track);
    await this.repo.recordPlayHistory(track, sessionId, historyContext);
    await this.repo.replaceQueue(sessionId, queue);
    await this.repo.updateSessionState(sessionId, {
      status: 'playing',
      currentTrack: track,
    });

    const events: ServerRadioEvent[] = [
      { type: 'dj_speak', text },
      { type: 'play_song', track, queue },
    ];

    for (const event of events) {
      await this.repo.appendEvent(sessionId, event);
    }

    return { events };
  }
}

function createContextSnapshot(date = new Date()): ContextSnapshot {
  return {
    localTime: date.toISOString(),
    timeOfDay: getTimeOfDay(date),
  };
}

function getTimeOfDay(date: Date): ContextSnapshot['timeOfDay'] {
  const hour = date.getHours();

  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'day';
  if (hour >= 18 && hour < 22) return 'evening';

  return 'night';
}
