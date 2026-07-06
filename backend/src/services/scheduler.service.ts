interface LockPort {
  withLock<T>(key: string, fn: () => Promise<T>): Promise<T>;
}

interface SchedulerJobs {
  cleanupSessions(): Promise<void>;
  refreshTasteProfiles(): Promise<void>;
}

interface SchedulerLogger {
  error(error: unknown, message: string): void;
}

interface SchedulerOptions {
  intervalMs?: number;
  logger?: SchedulerLogger;
}

export interface TasteRefreshQuery {
  recentSince: Date;
  staleBefore: Date;
  limit: number;
}

interface TasteRefreshRepository {
  findUsersForTasteRefresh(input: TasteRefreshQuery): Promise<string[]>;
}

interface TasteRefreshService {
  distill(userId: string): Promise<unknown>;
}

interface TasteRefreshJobOptions {
  now?: () => Date;
  limit?: number;
  staleAfterMs?: number;
  recentWindowMs?: number;
}

const DEFAULT_TASTE_REFRESH_LIMIT = 20;
const DEFAULT_TASTE_STALE_AFTER_MS = 24 * 60 * 60 * 1000;
const DEFAULT_TASTE_RECENT_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

export class SchedulerService {
  private readonly intervalMs: number;
  private readonly logger?: SchedulerLogger;
  private timer: ReturnType<typeof globalThis.setInterval> | null = null;
  private running = false;

  constructor(
    private readonly lock: LockPort,
    private readonly jobs: SchedulerJobs,
    options: SchedulerOptions = {}
  ) {
    this.intervalMs = options.intervalMs ?? 5 * 60 * 1000;
    this.logger = options.logger;
  }

  async runDueJobs(): Promise<void> {
    await this.lock.withLock('scheduler:due-jobs', async () => {
      await this.jobs.cleanupSessions();
      await this.jobs.refreshTasteProfiles();
    });
  }

  start(): void {
    if (this.timer) {
      return;
    }

    this.timer = globalThis.setInterval(() => {
      void this.runOnceSafely();
    }, this.intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (!this.timer) {
      return;
    }

    globalThis.clearInterval(this.timer);
    this.timer = null;
  }

  private async runOnceSafely(): Promise<void> {
    if (this.running) {
      return;
    }

    this.running = true;
    try {
      await this.runDueJobs();
    } catch (error) {
      this.logger?.error(error, 'Scheduled FreqRadio jobs failed');
    } finally {
      this.running = false;
    }
  }
}

export function createTasteRefreshJob(
  repo: TasteRefreshRepository,
  taste: TasteRefreshService,
  options: TasteRefreshJobOptions = {}
): () => Promise<void> {
  const now = options.now ?? (() => new Date());
  const limit = options.limit ?? DEFAULT_TASTE_REFRESH_LIMIT;
  const staleAfterMs = options.staleAfterMs ?? DEFAULT_TASTE_STALE_AFTER_MS;
  const recentWindowMs = options.recentWindowMs ?? DEFAULT_TASTE_RECENT_WINDOW_MS;

  return async () => {
    const currentTime = now();
    const userIds = await repo.findUsersForTasteRefresh({
      limit,
      recentSince: new Date(currentTime.getTime() - recentWindowMs),
      staleBefore: new Date(currentTime.getTime() - staleAfterMs),
    });

    for (const userId of userIds) {
      await taste.distill(userId);
    }
  };
}
