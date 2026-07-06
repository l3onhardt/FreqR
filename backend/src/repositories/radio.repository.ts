import { Prisma, type PrismaClient } from '@prisma/client';
import type { Track, TrackSource } from '../types/music.js';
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

interface SessionWithQueue {
  id: string;
  userId: string;
  status: RadioSessionSnapshot['status'];
  mode: RadioSessionSnapshot['mode'];
  mood: string | null;
  quiet: boolean;
  currentTrack: Prisma.JsonValue | null;
  startedAt: Date;
  lastActiveAt: Date;
  queueItems: Array<{ track: Prisma.JsonValue }>;
}

export class RadioRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findActiveSession(userId: string): Promise<RadioSessionSnapshot | null> {
    const session = await this.prisma.radioSession.findFirst({
      where: { userId, status: { not: 'ended' } },
      orderBy: { lastActiveAt: 'desc' },
      include: { queueItems: { orderBy: { position: 'asc' } } },
    });

    return session ? toSnapshot(session as SessionWithQueue) : null;
  }

  async createSession(input: CreateSessionInput): Promise<RadioSessionSnapshot> {
    const session = await this.prisma.radioSession.create({
      data: {
        userId: input.userId,
        status: 'idle',
        mode: input.mode,
        mood: input.mood,
      },
      include: { queueItems: { orderBy: { position: 'asc' } } },
    });

    return toSnapshot(session as SessionWithQueue);
  }

  async getSessionSnapshot(sessionId: string): Promise<RadioSessionSnapshot | null> {
    const session = await this.prisma.radioSession.findUnique({
      where: { id: sessionId },
      include: { queueItems: { orderBy: { position: 'asc' } } },
    });

    return session ? toSnapshot(session as SessionWithQueue) : null;
  }

  async replaceQueue(sessionId: string, tracks: Track[]): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.playQueueItem.deleteMany({ where: { sessionId } }),
      this.prisma.playQueueItem.createMany({
        data: tracks.map((track, position) => ({
          sessionId,
          position,
          status: 'queued',
          reason: track.source,
          track: toJson(track),
        })),
      }),
    ]);
  }

  async updateSessionState(
    sessionId: string,
    input: { status?: RadioSessionStatus; currentTrack?: Track | null }
  ): Promise<void> {
    await this.prisma.radioSession.update({
      where: { id: sessionId },
      data: {
        ...(input.status ? { status: input.status } : {}),
        ...(Object.prototype.hasOwnProperty.call(input, 'currentTrack')
          ? { currentTrack: input.currentTrack ? toJson(input.currentTrack) : Prisma.JsonNull }
          : {}),
        lastActiveAt: new Date(),
      },
    });
  }

  async touchSession(sessionId: string, input: { status?: RadioSessionStatus } = {}): Promise<void> {
    await this.prisma.radioSession.update({
      where: { id: sessionId },
      data: {
        ...(input.status ? { status: input.status } : {}),
        lastActiveAt: new Date(),
      },
    });
  }

  async setQuietMode(sessionId: string, userId: string, quiet: boolean): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.radioSession.update({
        where: { id: sessionId },
        data: { quiet, lastActiveAt: new Date() },
      }),
      this.prisma.userPreference.upsert({
        where: { userId },
        create: { userId, quiet },
        update: { quiet },
      }),
    ]);
  }

  async appendEvent(sessionId: string, event: ServerRadioEvent, replayable = true): Promise<void> {
    await this.prisma.radioEvent.create({
      data: {
        sessionId,
        type: event.type,
        payload: toJson(event),
        replayable,
      },
    });
  }

  async recordFailedTrack(track: Track, reason: string): Promise<void> {
    const now = new Date();
    const retryAfter = new Date(now.getTime() + 30 * 60 * 1000);

    await this.prisma.failedTrack.upsert({
      where: { originalId: track.originalId },
      create: {
        originalId: track.originalId,
        encryptedId: track.encryptedId,
        title: track.title,
        artist: track.artist,
        reason,
        retryAfter,
      },
      update: {
        encryptedId: track.encryptedId,
        title: track.title,
        artist: track.artist,
        reason,
        failedAt: now,
        retryAfter,
      },
    });
  }

  async recordPlayHistory(
    track: Track,
    sessionId: string,
    context: Record<string, unknown> = {}
  ): Promise<void> {
    const session = await this.prisma.radioSession.findUnique({
      where: { id: sessionId },
      select: { userId: true },
    });
    if (!session) {
      throw new Error(`Radio session not found: ${sessionId}`);
    }

    await this.prisma.playHistory.create({
      data: {
        userId: session.userId,
        sessionId,
        songId: track.originalId,
        originalId: track.originalId,
        encryptedId: track.encryptedId,
        songName: track.title,
        artist: track.artist,
        album: track.album ?? null,
        playedAt: new Date(),
        source: track.source,
        userRequested: track.source === 'search',
        context: toJson(context),
      },
    });
  }

  async getTasteProfile(userId: string): Promise<unknown | null> {
    const profile = await this.prisma.tasteProfile.findUnique({
      where: { userId },
      select: { profile: true },
    });

    return profile?.profile ?? null;
  }

  async getRecentTracks(userId: string, limit = 5): Promise<Track[]> {
    const rows = await this.prisma.playHistory.findMany({
      where: { userId, failureReason: null },
      orderBy: { playedAt: 'desc' },
      take: limit,
    });

    return rows.map((row) => {
      const originalId = row.originalId ?? row.songId;
      const encryptedId = row.encryptedId ?? originalId;

      return {
        title: row.songName,
        artist: row.artist,
        album: row.album ?? undefined,
        encryptedId,
        originalId,
        playable: true,
        source: toTrackSource(row.source),
        url: `https://music.163.com/#/song?id=${originalId}`,
      };
    });
  }

  async endSession(sessionId: string): Promise<void> {
    await this.prisma.radioSession.update({
      where: { id: sessionId },
      data: {
        status: 'ended',
        endedAt: new Date(),
      },
    });
  }
}

function toSnapshot(session: SessionWithQueue): RadioSessionSnapshot {
  return {
    id: session.id,
    userId: session.userId,
    status: session.status,
    mode: session.mode,
    mood: session.mood ?? undefined,
    quiet: session.quiet,
    currentTrack: session.currentTrack ? fromJsonTrack(session.currentTrack) : undefined,
    queue: session.queueItems.map((item) => fromJsonTrack(item.track)),
    startedAt: session.startedAt.toISOString(),
    lastActiveAt: session.lastActiveAt.toISOString(),
  };
}

function fromJsonTrack(value: Prisma.JsonValue): Track {
  return value as unknown as Track;
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

function toTrackSource(value: string | null): TrackSource {
  if (
    value === 'search' ||
    value === 'daily' ||
    value === 'playlist' ||
    value === 'liked' ||
    value === 'fallback'
  ) {
    return value;
  }

  return 'fallback';
}
