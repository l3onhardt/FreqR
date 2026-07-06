import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { integrationDatabaseAvailable } from './database.js';

const hasIntegrationDatabase = await integrationDatabaseAvailable();

describe.skipIf(!hasIntegrationDatabase)('radio backend integration smoke', () => {
  it('reports CLI setup state through HTTP', async () => {
    const app = await buildApp();
    const response = await app.inject({ method: 'GET', url: '/api/music/status' });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toHaveProperty('status.installed');
    expect(response.json()).not.toHaveProperty('stdout');
  });

  it('exposes CLI capability discovery through HTTP without raw CLI output', async () => {
    const app = await buildApp();
    const response = await app.inject({ method: 'GET', url: '/api/music/capabilities' });
    await app.close();

    expect([200, 503]).toContain(response.statusCode);
    expect(response.json()).toHaveProperty('capabilities');
    expect(response.json()).not.toHaveProperty('stdout');
    expect(response.json()).not.toHaveProperty('stderr');
  });

  it('reports operations health without throwing when CLI is unavailable', async () => {
    const app = await buildApp();
    const response = await app.inject({ method: 'GET', url: '/api/ops/health' });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toHaveProperty('components.cli');
  });
});
