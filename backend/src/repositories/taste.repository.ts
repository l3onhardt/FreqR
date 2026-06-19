import { Prisma, type PrismaClient } from '@prisma/client';
import type { TasteProfileDto, TasteRepositoryPort, TasteTrack } from '../services/taste.service.js';

export class TasteRepository implements TasteRepositoryPort {
  constructor(private readonly prisma: PrismaClient) {}

  async saveProfile(userId: string, profile: TasteProfileDto): Promise<TasteProfileDto> {
    await this.prisma.tasteProfile.upsert({
      where: { userId },
      create: {
        userId,
        profile: toJson(profile),
        lastDistilledAt: new Date(profile.updatedAt),
      },
      update: {
        profile: toJson(profile),
        lastDistilledAt: new Date(profile.updatedAt),
      },
    });

    return profile;
  }

  async getProfile(userId: string): Promise<TasteProfileDto | null> {
    const profile = await this.prisma.tasteProfile.findUnique({
      where: { userId },
    });

    return profile ? (profile.profile as unknown as TasteProfileDto) : null;
  }

  async getPlayHistory(userId: string, limit = 100): Promise<TasteTrack[]> {
    const rows = await this.prisma.playHistory.findMany({
      where: { userId, failureReason: null },
      orderBy: { playedAt: 'desc' },
      take: limit,
    });

    return rows.map((row) => ({
      title: row.songName,
      artist: row.artist,
      album: row.album,
      source: row.source,
      playedAt: row.playedAt,
    }));
  }
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}
