import { describe, expect, it, vi } from 'vitest';
import { ContextService } from '../src/services/context.service.js';

describe('ContextService', () => {
  it('classifies local time into time of day', async () => {
    const service = new ContextService({
      now: () => new Date('2026-06-19T23:30:00.000Z'),
    });

    await expect(service.getSnapshot()).resolves.toMatchObject({
      localTime: '2026-06-19T23:30:00.000Z',
      timeOfDay: 'night',
    });
  });

  it('uses cached weather when weather provider fails after a successful snapshot', async () => {
    const weather = vi
      .fn()
      .mockResolvedValueOnce({ summary: 'light rain', temperatureC: 22 })
      .mockRejectedValueOnce(new Error('weather down'));
    const service = new ContextService({
      now: () => new Date('2026-06-19T10:00:00.000Z'),
      weather,
    });

    await service.getSnapshot();

    await expect(service.getSnapshot()).resolves.toMatchObject({
      localTime: '2026-06-19T10:00:00.000Z',
      timeOfDay: 'day',
      weather: { summary: 'light rain', temperatureC: 22 },
    });
  });
});
