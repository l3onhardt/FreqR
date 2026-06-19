import { describe, expect, it, vi } from 'vitest';
import { SchedulerService } from '../src/services/scheduler.service.js';

describe('SchedulerService', () => {
  it('runs cleanup and taste refresh jobs behind a lock', async () => {
    const lock = {
      withLock: vi.fn(async (_key, fn) => fn()),
    };
    const jobs = {
      cleanupSessions: vi.fn(async () => undefined),
      refreshTasteProfiles: vi.fn(async () => undefined),
    };

    const scheduler = new SchedulerService(lock as any, jobs);
    await scheduler.runDueJobs();

    expect(lock.withLock).toHaveBeenCalledWith('scheduler:due-jobs', expect.any(Function));
    expect(jobs.cleanupSessions).toHaveBeenCalled();
    expect(jobs.refreshTasteProfiles).toHaveBeenCalled();
  });
});
