import { describe, expect, it } from 'vitest';
import {
  createSessionRequestInit,
  extractSessionIdFromCreateSessionResponse,
  getNcmCliSetupSteps,
  toBackendProgress,
} from './radioContract';

describe('radio backend contract helpers', () => {
  it('sends an explicit JSON object when creating sessions', () => {
    expect(createSessionRequestInit()).toEqual({
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
  });

  it('extracts the session id from the backend session_snapshot event', () => {
    const sessionId = extractSessionIdFromCreateSessionResponse({
      events: [
        {
          type: 'session_snapshot',
          session: {
            id: 'session-123',
            userId: 'user-1',
            status: 'idle',
            mode: 'daily',
            quiet: false,
            queue: [],
            startedAt: '2026-06-20T08:00:00.000Z',
            lastActiveAt: '2026-06-20T08:00:00.000Z',
          },
        },
      ],
    });

    expect(sessionId).toBe('session-123');
  });

  it('uses the official ncm-cli package and command names in setup steps', () => {
    const commands = getNcmCliSetupSteps().map((step) => step.command);

    expect(commands).toContain('npm install -g @music163/ncm-cli');
    expect(commands).toContain('ncm-cli login');
    expect(commands).not.toContain('npm install -g @unbyte/ncm-cli');
    expect(commands).not.toContain('ncm login');
  });

  it('normalizes browser progress percentages into backend 0-1 progress', () => {
    expect(toBackendProgress(0)).toBe(0);
    expect(toBackendProgress(50)).toBe(0.5);
    expect(toBackendProgress(100)).toBe(1);
    expect(toBackendProgress(180)).toBe(1);
  });
});
