import type { DjBrain, DjDecisionInput, DjDecisionSource } from '../types/dj.js';
import type { ContextSnapshot } from '../types/context.js';
import type { Track } from '../types/music.js';
import type {
  ClientRadioEvent,
  RadioMode,
  RadioSessionSnapshot,
  ServerRadioEvent,
} from '../types/radio.js';
import type { MusicSkillService } from './music-skill.service.js';
import {
  NcmCliCommandError,
  NcmCliQuotaError,
  NcmCliSetupError,
} from './ncm-cli.service.js';
import type { TtsService } from './tts.service.js';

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

interface RadioSessionRepository {
  findActiveSession(input: string): Promise<RadioSessionSnapshot | null>;
  createSession(input: CreateInput): Promise<RadioSessionSnapshot>;
  getSessionSnapshot(sessionId: string): Promise<RadioSessionSnapshot | null>;
  replaceQueue(sessionId: string, tracks: Track[]): Promise<void>;
  updateSessionState(
    sessionId: string,
    input: { status?: RadioSessionSnapshot['status']; currentTrack?: Track | null }
  ): Promise<void>;
  touchSession(sessionId: string, input?: { status?: RadioSessionSnapshot['status'] }): Promise<void>;
  setQuietMode(sessionId: string, userId: string, quiet: boolean): Promise<void>;
  appendEvent(sessionId: string, event: ServerRadioEvent, replayable?: boolean): Promise<void>;
  recordPlayHistory(track: Track, sessionId: string, context?: Record<string, unknown>): Promise<void>;
  getTasteProfile?(userId: string): Promise<unknown | null>;
  getRecentTracks?(userId: string, limit: number): Promise<Track[]>;
}

const NEXT_TRACK_PROGRESS_THRESHOLD = 0.85;

export class RadioSessionService {
  private readonly progressHandledSessions = new Set<string>();

  constructor(
    private readonly repo: RadioSessionRepository,
    private readonly music: MusicSkillService,
    private readonly brain: DjBrain,
    private readonly tts?: TtsService
  ) {}

  async createOrResume(input: CreateInput): Promise<{ events: ServerRadioEvent[] }> {
    const session =
      (await this.repo.findActiveSession(input.userId)) ?? (await this.repo.createSession(input));
    const event: ServerRadioEvent = { type: 'session_snapshot', session };

    await this.appendEvent(session.id, event);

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
    const owner = await this.ensureSessionOwner(sessionId, userId);
    if (!owner.ok) return { events: [owner.event] };

    const ready = await this.music.ensureReady();
    if (!ready.ready) {
      return this.appendSetupRequired(sessionId, ready.reason, ready.message);
    }

    const decisionInput = await this.createDecisionInput(userId, owner.session, { requestText: text });
    const decision = await this.brain.decideNext(decisionInput);

    if (decision.kind !== 'play_track') {
      const event = await this.createDjSpeakEvent(decision.djText, decision.source);
      await this.repo.touchSession(sessionId);
      await this.appendEvent(sessionId, event);

      return { events: [event] };
    }

    return this.runCliSafely(sessionId, async () => {
      const tracks = await this.music.searchPlayable(decision.searchQuery, `用户点歌：${text}`);

      return this.playFirstTrack(sessionId, decision.djText, tracks, {
        trigger: 'user_request',
        djText: decision.djText,
      }, decision.source, decisionInput);
    });
  }

  async handleAction(
    sessionId: string,
    userId: string,
    action: QuickActionEvent
  ): Promise<{ events: ServerRadioEvent[] }> {
    const owner = await this.ensureSessionOwner(sessionId, userId);
    if (!owner.ok) return { events: [owner.event] };

    const feedback = controlFeedback(action.action);

    switch (action.action) {
      case 'skip':
      case 'random': {
        return this.runCliSafely(sessionId, async () => {
          const snapshot = await this.repo.getSessionSnapshot(sessionId);
          const tracks =
            action.action === 'skip' && snapshot && snapshot.queue.length > 0
              ? snapshot.queue
              : await this.music.getDailyQueue(5);

          return this.playFirstTrack(sessionId, feedback.text, tracks, {
            trigger: 'user_request',
            djText: feedback.text,
          }, undefined, undefined, false);
        });
      }
      case 'pause': {
        return this.runCliSafely(sessionId, async () => {
          await this.music.pausePlayback();
          return this.appendControlEvent(sessionId, feedback.text, feedback.source, { status: 'paused' });
        });
      }
      case 'resume': {
        return this.runCliSafely(sessionId, async () => {
          await this.music.resumePlayback();
          return this.appendControlEvent(sessionId, feedback.text, feedback.source, { status: 'playing' });
        });
      }
      case 'previous': {
        return this.runCliSafely(sessionId, async () => {
          await this.music.previousPlayback();
          return this.appendControlEvent(sessionId, feedback.text, feedback.source, { status: 'playing' });
        });
      }
      case 'volume_up': {
        return this.runCliSafely(sessionId, async () => {
          await this.music.adjustVolume(10);
          return this.appendControlEvent(sessionId, feedback.text, feedback.source);
        });
      }
      case 'volume_down': {
        return this.runCliSafely(sessionId, async () => {
          await this.music.adjustVolume(-10);
          return this.appendControlEvent(sessionId, feedback.text, feedback.source);
        });
      }
      case 'quiet': {
        await this.repo.setQuietMode(sessionId, userId, true);
        return this.appendControlEvent(sessionId, feedback.text, feedback.source);
      }
      case 'favorite': {
        return this.runCliSafely(sessionId, async () => {
          const snapshot = await this.repo.getSessionSnapshot(sessionId);
          if (snapshot?.currentTrack) {
            await this.music.favoriteTrack(snapshot.currentTrack);
          }

          return this.appendControlEvent(sessionId, feedback.text, feedback.source);
        });
      }
    }
  }

  async handleProgress(
    sessionId: string,
    _userId: string,
    status: PlaybackStatusEvent
  ): Promise<{ events: ServerRadioEvent[] }> {
    const owner = await this.ensureSessionOwner(sessionId, _userId);
    if (!owner.ok) return { events: [owner.event] };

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
      const djText = '下一首来了。';

      return this.runCliSafely(sessionId, async () => {
        const snapshot = await this.repo.getSessionSnapshot(sessionId);
        const tracks = snapshot && snapshot.queue.length > 0 ? snapshot.queue : await this.music.getDailyQueue(5);

        return this.playFirstTrack(sessionId, djText, tracks, {
          trigger: 'progress',
          djText,
        }, 'fallback');
      });
    } catch (error) {
      this.progressHandledSessions.delete(sessionId);
      throw error;
    }
  }

  async pollPlayback(sessionId: string, userId: string): Promise<{ events: ServerRadioEvent[] }> {
    const owner = await this.ensureSessionOwner(sessionId, userId);
    if (!owner.ok) return { events: [owner.event] };

    return this.runCliSafely(sessionId, async () => {
      const state = await this.music.getPlaybackState();

      return this.handleProgress(sessionId, userId, {
        type: 'playback_status',
        playing: state.playing,
        progress: state.progress,
        currentTrackId: state.currentTrack?.originalId,
        volume: state.volume ?? 1,
        timestamp: Date.now(),
      });
    });
  }

  private async appendSetupRequired(
    sessionId: string,
    reason: 'cli_missing' | 'cli_unconfigured' | 'cli_logged_out',
    message: string
  ): Promise<{ events: ServerRadioEvent[] }> {
    const event: ServerRadioEvent = { type: 'setup_required', reason, message };
    await this.repo.updateSessionState(sessionId, { status: 'setup_required' });
    await this.appendEvent(sessionId, event);

    return { events: [event] };
  }

  private async ensureSessionOwner(
    sessionId: string,
    userId: string
  ): Promise<{ ok: true; session: RadioSessionSnapshot } | { ok: false; event: ServerRadioEvent }> {
    const snapshot = await this.repo.getSessionSnapshot(sessionId);
    if (snapshot && snapshot.userId === userId) {
      return { ok: true, session: snapshot };
    }

    return {
      ok: false,
      event: {
        type: 'error',
        code: 'session_not_found',
        message: 'Session not found',
        recoverable: false,
      },
    };
  }

  private async runCliSafely(
    sessionId: string,
    operation: () => Promise<{ events: ServerRadioEvent[] }>
  ): Promise<{ events: ServerRadioEvent[] }> {
    try {
      return await operation();
    } catch (error) {
      const event = this.toSafeCliEvent(error);
      if (!event) {
        throw error;
      }

      if (event.type === 'setup_required') {
        await this.repo.updateSessionState(sessionId, { status: 'setup_required' });
      } else {
        await this.repo.touchSession(sessionId);
      }

      await this.appendEvent(sessionId, event);

      return { events: [event] };
    }
  }

  private toSafeCliEvent(error: unknown): ServerRadioEvent | null {
    if (error instanceof NcmCliSetupError) {
      return {
        type: 'setup_required',
        reason: error.reason,
        message: error.message,
      };
    }

    if (error instanceof NcmCliQuotaError) {
      return {
        type: 'error',
        code: 'cli_quota_exceeded',
        message: 'ncm-cli quota exceeded. Try again later.',
        recoverable: true,
      };
    }

    if (error instanceof NcmCliCommandError) {
      return {
        type: 'error',
        code: 'cli_command_failed',
        message: 'ncm-cli command failed. Check backend setup and CLI capabilities.',
        recoverable: true,
      };
    }

    return null;
  }

  private async appendControlEvent(
    sessionId: string,
    text: string,
    source?: DjDecisionSource,
    state?: { status: 'playing' | 'paused' }
  ): Promise<{ events: ServerRadioEvent[] }> {
    if (state) {
      await this.repo.updateSessionState(sessionId, state);
    } else {
      await this.repo.touchSession(sessionId);
    }

    const event = this.createDjTextEvent(text, source);
    await this.appendEvent(sessionId, event);

    return { events: [event] };
  }

  private async playFirstTrack(
    sessionId: string,
    text: string,
    tracks: Track[],
    historyContext: PlayHistoryContext,
    source?: DjDecisionSource,
    decisionInput?: DjDecisionInput,
    synthesizeSpeech = true
  ): Promise<{ events: ServerRadioEvent[] }> {
    const track = await this.choosePlayableTrack(tracks, decisionInput);
    if (!track) {
      const event: ServerRadioEvent = {
        type: 'error',
        code: 'no_track',
        message: 'No playable track found',
        recoverable: true,
      };
      await this.repo.touchSession(sessionId);
      await this.appendEvent(sessionId, event);

      return { events: [event] };
    }

    const queue = withoutSelectedTrack(tracks, track);

    await this.music.playTrack(track);
    await this.repo.recordPlayHistory(track, sessionId, historyContext);
    await this.repo.replaceQueue(sessionId, queue);
    await this.repo.updateSessionState(sessionId, {
      status: 'playing',
      currentTrack: track,
    });

    const speechEvent = synthesizeSpeech
      ? await this.createDjSpeakEvent(text, source)
      : this.createDjTextEvent(text, source);
    const events: ServerRadioEvent[] = [speechEvent, { type: 'play_song', track, queue }];

    for (const event of events) {
      await this.appendEvent(sessionId, event);
    }

    return { events };
  }

  private async choosePlayableTrack(
    tracks: Track[],
    decisionInput?: DjDecisionInput
  ): Promise<Track | undefined> {
    if (!decisionInput || !this.brain.chooseTrack || tracks.length === 0) {
      return tracks[0];
    }

    try {
      const choice = await this.brain.chooseTrack({ ...decisionInput, candidates: tracks });
      return tracks.find((track) => track.originalId === choice.originalId) ?? tracks[0];
    } catch {
      return tracks[0];
    }
  }

  private async createDecisionInput(
    userId: string,
    session: RadioSessionSnapshot,
    input: { requestText?: string; action?: QuickActionEvent['action'] }
  ) {
    const [tasteProfile, recentTracks] = await Promise.all([
      this.repo.getTasteProfile ? this.repo.getTasteProfile(userId) : null,
      this.repo.getRecentTracks ? this.repo.getRecentTracks(userId, 5) : [],
    ]);

    return {
      userId,
      ...input,
      context: createContextSnapshot(),
      currentTrack: session.currentTrack,
      recentTracks,
      ...(tasteProfile ? { tasteProfile } : {}),
    };
  }

  private async appendEvent(
    sessionId: string,
    event: ServerRadioEvent,
    replayable = true
  ): Promise<void> {
    const persisted = toPersistedEvent(event);
    if (replayable) {
      await this.repo.appendEvent(sessionId, persisted);
      return;
    }

    await this.repo.appendEvent(sessionId, persisted, replayable);
  }

  private createDjTextEvent(text: string, source?: DjDecisionSource): ServerRadioEvent {
    return { type: 'dj_speak', text, ...(source ? { source } : {}) };
  }

  private async createDjSpeakEvent(text: string, source?: DjDecisionSource): Promise<ServerRadioEvent> {
    if (!this.tts) {
      return this.createDjTextEvent(text, source);
    }

    const spoken = await this.tts.speak(text);
    const event: Extract<ServerRadioEvent, { type: 'dj_speak' }> = {
      type: 'dj_speak',
      text,
    };

    if (source) {
      event.source = source;
    }

    if (spoken.audioUrl) {
      event.audioUrl = spoken.audioUrl;
    }

    if (spoken.durationSeconds !== undefined) {
      event.durationSeconds = spoken.durationSeconds;
    }

    return event;
  }
}

function controlFeedback(action: QuickActionEvent['action']): { text: string; source: DjDecisionSource } {
  switch (action) {
    case 'skip':
      return { text: '好，我给你切下一首。', source: 'fallback' };
    case 'random':
      return { text: '换一首新的。', source: 'fallback' };
    case 'pause':
      return { text: '先暂停。', source: 'fallback' };
    case 'resume':
      return { text: '继续播放。', source: 'fallback' };
    case 'previous':
      return { text: '回到上一首。', source: 'fallback' };
    case 'volume_up':
      return { text: '音量调高一点。', source: 'fallback' };
    case 'volume_down':
      return { text: '音量调低一点。', source: 'fallback' };
    case 'quiet':
      return { text: '我少说一点。', source: 'fallback' };
    case 'favorite':
      return { text: '已加入喜欢。', source: 'fallback' };
  }
}

function withoutSelectedTrack(tracks: Track[], selected: Track): Track[] {
  const selectedIndex = tracks.findIndex((track) => track.originalId === selected.originalId);
  if (selectedIndex < 0) {
    return tracks.slice(1);
  }

  return [...tracks.slice(0, selectedIndex), ...tracks.slice(selectedIndex + 1)];
}

function toPersistedEvent(event: ServerRadioEvent): ServerRadioEvent {
  if (event.type !== 'dj_speak' || !event.audioUrl?.startsWith('data:')) {
    return event;
  }

  const persisted = { ...event };
  delete persisted.audioUrl;

  return persisted;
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
