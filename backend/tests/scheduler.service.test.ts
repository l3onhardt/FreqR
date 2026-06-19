import { afterEach, describe, expect, it, vi } from 'vitest';
import { SchedulerService } from '../src/services/scheduler.service.js';

describe('SchedulerService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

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

  it('starts and stops a periodic in-process scheduler', async () => {
    vi.useFakeTimers();
    const lock = {
      withLock: vi.fn(async (_key, fn) => fn()),
    };
    const jobs = {
      cleanupSessions: vi.fn(async () => undefined),
      refreshTasteProfiles: vi.fn(async () => undefined),
    };
    const logger = { error: vi.fn() };
    const scheduler = new SchedulerService(lock as any, jobs, {
      intervalMs: 1_000,
      logger,
    });

    scheduler.start();
    await vi.advanceTimersByTimeAsync(1_000);
    scheduler.stop();
    await vi.advanceTimersByTimeAsync(2_000);

    expect(jobs.cleanupSessions).toHaveBeenCalledTimes(1);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('logs periodic scheduler failures without crashing the process', async () => {
    vi.useFakeTimers();
    const error = new Error('cleanup failed');
    const lock = {
      withLock: vi.fn(async (_key, fn) => fn()),
    };
    const jobs = {
      cleanupSessions: vi.fn(async () => {
        throw error;
      }),
      refreshTasteProfiles: vi.fn(async () => undefined),
    };
    const logger = { error: vi.fn() };
    const scheduler = new SchedulerService(lock as any, jobs, {
      intervalMs: 1_000,
      logger,
    });

    scheduler.start();
    await vi.advanceTimersByTimeAsync(1_000);
    scheduler.stop();

    expect(logger.error).toHaveBeenCalledWith(error, 'Scheduled FreqRadio jobs failed');
  });
});
