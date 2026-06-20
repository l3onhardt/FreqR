import type { NcmCliStatus, RadioSession, ServerRadioEvent } from './types';

export interface CreateSessionResponse {
  events?: ServerRadioEvent[];
}

export interface SetupStep {
  label: string;
  command?: string;
}

export interface MusicStatusResponse {
  status: NcmCliStatus;
}

const LOCAL_NCM_CLI_COMMAND = '.tools/ncm-cli/node_modules/.bin/ncm-cli';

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

export function toNcmCliStatusMessage(status: NcmCliStatus | null | undefined): string | null {
  if (!status) {
    return null;
  }

  if (!status.installed) {
    return `网易云 CLI 还没有安装。请先安装 @music163/ncm-cli，或在项目根目录准备本地 CLI 后刷新页面。`;
  }

  if (!status.configured) {
    return `网易云 CLI 已安装，但还没有配置开放平台凭据。请在项目根目录运行 ${LOCAL_NCM_CLI_COMMAND} configure，配置 appId/privateKey 后再登录网易云账号。`;
  }

  if (!status.loggedIn) {
    return `网易云 CLI 已配置，但还没有登录网易云账号。请在项目根目录运行 ${LOCAL_NCM_CLI_COMMAND} login，用网易云 App 扫码完成授权。`;
  }

  return null;
}

export function toBackendProgress(progressPercent: number): number {
  if (!Number.isFinite(progressPercent)) {
    return 0;
  }

  return Math.min(1, Math.max(0, progressPercent / 100));
}
