import type { RadioSession, ServerRadioEvent } from './types';

export interface CreateSessionResponse {
  events?: ServerRadioEvent[];
}

export interface SetupStep {
  label: string;
  command?: string;
}

export function createSessionRequestInit() {
  return {
    method: 'POST',
    credentials: 'include' as const,
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  };
}

export function extractSessionIdFromCreateSessionResponse(
  response: CreateSessionResponse
): string | null {
  const snapshot = response.events?.find(
    (event): event is Extract<ServerRadioEvent, { type: 'session_snapshot' }> =>
      event.type === 'session_snapshot'
  );

  return snapshot?.session.id ?? null;
}

export function extractSessionFromCreateSessionResponse(
  response: CreateSessionResponse
): RadioSession | null {
  const snapshot = response.events?.find(
    (event): event is Extract<ServerRadioEvent, { type: 'session_snapshot' }> =>
      event.type === 'session_snapshot'
  );

  return snapshot?.session ?? null;
}

export function getNcmCliSetupSteps(): SetupStep[] {
  return [
    {
      label: 'Install ncm-cli',
      command: 'npm install -g @music163/ncm-cli',
    },
    {
      label: 'Configure ncm-cli on this host',
      command: 'ncm-cli configure',
    },
    {
      label: 'Login to NetEase Cloud Music',
      command: 'ncm-cli login',
    },
    {
      label: 'Refresh this page after setup completes',
    },
  ];
}

export function toBackendProgress(progressPercent: number): number {
  if (!Number.isFinite(progressPercent)) {
    return 0;
  }

  return Math.min(1, Math.max(0, progressPercent / 100));
}
