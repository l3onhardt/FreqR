import type { Track } from '../types/music.js';
import type {
  RadioMode,
  RadioSessionSnapshot,
  RadioSessionStatus,
  ServerRadioEvent,
} from '../types/radio.js';

interface CreateSessionInput {
  userId: string;
  mode: RadioMode;
  mood?: string;
}

export class InMemoryRadioRepository {
  private readonly sessions = new Map<string, RadioSessionSnapshot>();
  private sequence = 0;

  async findActiveSession(userId: string): Promise<RadioSessionSnapshot | null> {
    return (
      Array.from(this.sessions.values()).find(
        (session) => session.userId === userId && session.status !== 'ended'
      ) ?? null
    );
  }

  async createSession(input: CreateSessionInput): Promise<RadioSessionSnapshot> {
    const now = new Date().toISOString();
    const session: RadioSessionSnapshot = {
      id: `local-session-${++this.sequence}`,
      userId: input.userId,
      status: 'idle',
      mode: input.mode,
      mood: input.mood,
      quiet: false,
      queue: [],
      startedAt: now,
      lastActiveAt: now,
    };
    this.sessions.set(session.id, session);

    return session;
  }

  async getSessionSnapshot(sessionId: string): Promise<RadioSessionSnapshot | null> {
    return this.sessions.get(sessionId) ?? null;
  }

  async replaceQueue(sessionId: string, tracks: Track[]): Promise<void> {
    this.updateSession(sessionId, { queue: tracks });
  }

  async updateSessionState(
    sessionId: string,
    input: { status?: RadioSessionStatus; currentTrack?: Track | null }
  ): Promise<void> {
    const patch: Partial<RadioSessionSnapshot> = {};
    if (input.status) patch.status = input.status;
    if (Object.prototype.hasOwnProperty.call(input, 'currentTrack')) {
      patch.currentTrack = input.currentTrack ?? undefined;
    }

    this.updateSession(sessionId, patch);
  }

  async touchSession(sessionId: string, input: { status?: RadioSessionStatus } = {}): Promise<void> {
    this.updateSession(sessionId, input.status ? { status: input.status } : {});
  }

  async setQuietMode(sessionId: string, _userId: string, quiet: boolean): Promise<void> {
    this.updateSession(sessionId, { quiet });
  }

  async appendEvent(_sessionId: string, _event: ServerRadioEvent, _replayable = true): Promise<void> {
    return undefined;
  }

  async recordFailedTrack(_track: Track, _reason: string): Promise<void> {
    return undefined;
  }

  async recordPlayHistory(_track: Track, _sessionId: string, _context: Record<string, unknown> = {}): Promise<void> {
    return undefined;
  }

  async endSession(sessionId: string): Promise<void> {
    this.updateSession(sessionId, { status: 'ended' });
  }

  private updateSession(sessionId: string, patch: Partial<RadioSessionSnapshot>): void {
    const current = this.sessions.get(sessionId);
    if (!current) {
      throw new Error(`Radio session not found: ${sessionId}`);
    }

    this.sessions.set(sessionId, {
      ...current,
      ...patch,
      lastActiveAt: new Date().toISOString(),
    });
  }
}
