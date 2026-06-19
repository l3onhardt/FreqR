interface LockPort {
  withLock<T>(key: string, fn: () => Promise<T>): Promise<T>;
}

interface SchedulerJobs {
  cleanupSessions(): Promise<void>;
  refreshTasteProfiles(): Promise<void>;
}

export class SchedulerService {
  constructor(
    private readonly lock: LockPort,
    private readonly jobs: SchedulerJobs
  ) {}

  async runDueJobs(): Promise<void> {
    await this.lock.withLock('scheduler:due-jobs', async () => {
      await this.jobs.cleanupSessions();
      await this.jobs.refreshTasteProfiles();
    });
  }
}
