import { describe, expect, it, vi } from 'vitest';
import { ContextService } from '../src/services/context.service.js';

describe('ContextService', () => {
  it('classifies local time into time of day', async () => {
    const now = new Date(2026, 5, 19, 23, 30, 0, 0);
    const service = new ContextService({
      now: () => now,
    });

    await expect(service.getSnapshot()).resolves.toMatchObject({
      localTime: now.toISOString(),
      timeOfDay: 'night',
    });
  });

  it('classifies 10:30 local time as morning', async () => {
    const service = new ContextService({
      now: () => new Date(2026, 5, 19, 10, 30, 0, 0),
    });

    await expect(service.getSnapshot()).resolves.toMatchObject({
      timeOfDay: 'morning',
    });
  });

  it('uses cached weather when weather provider fails after a successful snapshot', async () => {
    const now = new Date(2026, 5, 19, 10, 0, 0, 0);
    const weather = vi
      .fn()
      .mockResolvedValueOnce({ summary: 'light rain', temperatureC: 22 })
      .mockRejectedValueOnce(new Error('weather down'));
    const service = new ContextService({
      now: () => now,
      weather,
    });

    await service.getSnapshot();

    await expect(service.getSnapshot()).resolves.toMatchObject({
      localTime: now.toISOString(),
      timeOfDay: 'morning',
      weather: { summary: 'light rain', temperatureC: 22 },
    });
  });
});
