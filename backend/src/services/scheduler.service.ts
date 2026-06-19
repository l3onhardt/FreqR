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
