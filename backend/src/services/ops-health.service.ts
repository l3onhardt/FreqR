import type { NcmCliStatus } from '../types/music.js';

export type OpsHealthStatus = 'ok' | 'degraded';

export interface OpsHealthComponent {
  ok: boolean;
  message?: string;
}

export interface OpsHealth {
  status: OpsHealthStatus;
  components: {
    database: OpsHealthComponent;
    redis: OpsHealthComponent;
    cli: OpsHealthComponent;
    pi: OpsHealthComponent;
    tts: OpsHealthComponent;
  };
}

interface HealthPorts {
  database(): Promise<boolean>;
  redis(): Promise<boolean>;
  cli(): Promise<NcmCliStatus>;
  pi(): Promise<boolean>;
  tts(): Promise<boolean>;
}

export class OpsHealthService {
  constructor(private readonly ports: HealthPorts) {}

  async getHealth(): Promise<OpsHealth> {
    const [database, redis, cli, pi, tts] = await Promise.all([
      checkBooleanPort(this.ports.database),
      checkBooleanPort(this.ports.redis),
      checkCliPort(this.ports.cli),
      checkBooleanPort(this.ports.pi),
      checkBooleanPort(this.ports.tts),
    ]);

    const cliOk = cli.installed && cli.configured && cli.loggedIn;
    const components: OpsHealth['components'] = {
      database: { ok: database },
      redis: { ok: redis },
      cli: { ok: cliOk, message: sanitizeCliMessage(cli.message, cliOk) },
      pi: { ok: pi },
      tts: { ok: tts },
    };

    return {
      status: Object.values(components).every((component) => component.ok) ? 'ok' : 'degraded',
      components,
    };
  }
}

async function checkBooleanPort(port: () => Promise<boolean>): Promise<boolean> {
  try {
    return await port();
  } catch {
    return false;
  }
}

async function checkCliPort(port: () => Promise<NcmCliStatus>): Promise<NcmCliStatus> {
  try {
    return await port();
  } catch {
    return {
      installed: false,
      configured: false,
      loggedIn: false,
      message: 'ncm-cli status unavailable',
    };
  }
}

function sanitizeCliMessage(message: string, cliOk: boolean): string {
  const normalized = message.trim();

  if (!normalized) {
    return cliOk ? 'ncm-cli is ready' : 'ncm-cli is not ready';
  }

  if (containsSecretLikeContent(normalized)) {
    return cliOk ? 'ncm-cli is ready' : 'ncm-cli is not ready';
  }

  return normalized;
}

function containsSecretLikeContent(message: string): boolean {
  return [
    /stdout/i,
    /stderr/i,
    /\bapp[-_ ]?ids?\b/i,
    /\bprivate[-_ ]?key\b/i,
    /\btoken\b/i,
    /\bcookie\b/i,
    /\bsecret\b/i,
    /\bpassword\b/i,
    /\b(redis|postgres(?:ql)?|mysql|mongodb):\/\/\S+/i,
  ].some((pattern) => pattern.test(message));
}
