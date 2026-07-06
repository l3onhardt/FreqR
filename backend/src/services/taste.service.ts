export type TasteSource = 'liked' | 'history';

export interface TasteTrack {
  title: string;
  artist: string;
  album?: string | null;
  source?: string | null;
  playedAt?: string | Date;
}

export interface TasteMusicPort {
  getLikedSongs?(): Promise<TasteTrack[]>;
}

export interface TasteRepositoryPort {
  saveProfile(userId: string, profile: TasteProfileDto): Promise<TasteProfileDto>;
  getPlayHistory?(userId: string, limit: number): Promise<TasteTrack[]>;
}

export interface TasteProfileDto {
  summary: string;
  summarySource?: 'llm' | 'fallback';
  topArtists: string[];
  topAlbums: string[];
  topSources: string[];
  sourceCounts: {
    likedSongs: number;
    playHistory: number;
  };
  sampleSize: number;
  updatedAt: string;
}

export interface TasteProfilePatch {
  summary: string;
  topArtists?: string[];
  topAlbums?: string[];
  topSources?: string[];
}

export interface TasteDistiller {
  distillTaste(evidence: TasteEvidenceTrack[]): Promise<TasteProfilePatch>;
}

interface TasteServiceOptions {
  now?: () => Date;
  historyLimit?: number;
  distiller?: TasteDistiller;
}

export interface TasteEvidenceTrack extends TasteTrack {
  tasteSource: TasteSource;
}

export class TasteService {
  private readonly now: () => Date;
  private readonly historyLimit: number;
  private readonly distiller?: TasteDistiller;

  constructor(
    private readonly music: TasteMusicPort,
    private readonly repo: TasteRepositoryPort,
    options: TasteServiceOptions = {}
  ) {
    this.now = options.now ?? (() => new Date());
    this.historyLimit = options.historyLimit ?? 100;
    this.distiller = options.distiller;
  }

  async distill(userId: string): Promise<TasteProfileDto> {
    const likedSongs = this.music.getLikedSongs ? await this.music.getLikedSongs() : [];
    const playHistory = this.repo.getPlayHistory
      ? await this.repo.getPlayHistory(userId, this.historyLimit)
      : [];
    const evidence = [
      ...likedSongs.map((track): TasteEvidenceTrack => ({ ...track, tasteSource: 'liked' })),
      ...playHistory.map((track): TasteEvidenceTrack => ({ ...track, tasteSource: 'history' })),
    ];
    const fallback = buildProfile(evidence, likedSongs.length, playHistory.length, this.now());
    const profile = await this.applyDistiller(fallback, evidence);

    return this.repo.saveProfile(userId, profile);
  }

  private async applyDistiller(
    fallback: TasteProfileDto,
    evidence: TasteEvidenceTrack[]
  ): Promise<TasteProfileDto> {
    if (!this.distiller || evidence.length === 0) {
      return fallback;
    }

    try {
      const distilled = await this.distiller.distillTaste(evidence);
      const summary = distilled.summary.trim();
      if (!summary) {
        return fallback;
      }

      return {
        ...fallback,
        summary,
        summarySource: 'llm',
        topArtists: nonEmptyList(distilled.topArtists) ?? fallback.topArtists,
        topAlbums: nonEmptyList(distilled.topAlbums) ?? fallback.topAlbums,
        topSources: nonEmptyList(distilled.topSources) ?? fallback.topSources,
      };
    } catch {
      return fallback;
    }
  }
}

function buildProfile(
  evidence: TasteEvidenceTrack[],
  likedSongs: number,
  playHistory: number,
  updatedAt: Date
): TasteProfileDto {
  return {
    summary: summarize(evidence),
    summarySource: 'fallback',
    topArtists: topValues(evidence.map((track) => track.artist)),
    topAlbums: topValues(evidence.map((track) => track.album ?? undefined)),
    topSources: topValues(evidence.map((track) => track.source ?? undefined)),
    sourceCounts: {
      likedSongs,
      playHistory,
    },
    sampleSize: evidence.length,
    updatedAt: updatedAt.toISOString(),
  };
}

function summarize(evidence: TasteEvidenceTrack[]): string {
  if (evidence.length === 0) {
    return '暂无足够音乐数据，先从播放历史和喜欢的歌曲里积累偏好。';
  }

  const artists = topValues(evidence.map((track) => track.artist), 3);
  const albums = topValues(evidence.map((track) => track.album ?? undefined), 2);
  const base = `偏好艺术家：${artists.join('、')}`;

  if (albums.length === 0) {
    return `${base}。`;
  }

  return `${base}；常听专辑：${albums.join('、')}。`;
}

function nonEmptyList(values: string[] | undefined): string[] | undefined {
  const cleaned = values?.map((value) => value.trim()).filter(Boolean);

  return cleaned && cleaned.length > 0 ? cleaned : undefined;
}

function topValues(values: Array<string | null | undefined>, limit = 5): string[] {
  const counts = new Map<string, number>();

  for (const value of values) {
    const normalized = value?.trim();
    if (!normalized) {
      continue;
    }

    counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
  }

  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, limit)
    .map(([value]) => value);
}
