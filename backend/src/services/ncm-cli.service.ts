import { execFile } from 'node:child_process';

export interface CommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export type CommandRunner = (command: string, args: string[]) => Promise<CommandResult>;

export interface NcmCliStatus {
  installed: boolean;
  configured: boolean;
  loggedIn: boolean;
  version?: string;
  message: string;
}

export interface NcmTrack {
  title: string;
  artist: string;
  album?: string;
  encryptedId: string;
  originalId: string;
  playable: boolean;
  url: string;
}

interface NcmCliServiceOptions {
  runner?: CommandRunner;
}

export class NcmCliUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NcmCliUnavailableError';
  }
}

const defaultRunner: CommandRunner = (command, args) =>
  new Promise((resolve, reject) => {
    execFile(command, args, { timeout: 20_000 }, (error, stdout, stderr) => {
      if (error && 'code' in error && error.code === 'ENOENT') {
        reject(error);
        return;
      }

      resolve({
        stdout: stdout.toString(),
        stderr: stderr.toString(),
        exitCode:
          error && typeof (error as { code?: unknown }).code === 'number'
            ? ((error as { code: number }).code)
            : 0,
      });
    });
  });

export class NcmCliService {
  private readonly runner: CommandRunner;

  constructor(options: NcmCliServiceOptions = {}) {
    this.runner = options.runner ?? defaultRunner;
  }

  async getStatus(): Promise<NcmCliStatus> {
    let versionResult: CommandResult;

    try {
      versionResult = await this.runner('ncm-cli', ['--version']);
    } catch (error) {
      if (isMissingCommand(error)) {
        return {
          installed: false,
          configured: false,
          loggedIn: false,
          message: 'ncm-cli is not installed. Install with npm install -g @music163/ncm-cli.',
        };
      }

      throw error;
    }

    const version = firstLine(versionResult.stdout);
    const loginResult = await this.runner('ncm-cli', ['login', '--check']);
    const loginOutput = `${loginResult.stdout}\n${loginResult.stderr}`;

    if (loginResult.exitCode === 0) {
      return {
        installed: true,
        configured: true,
        loggedIn: true,
        version,
        message: 'ncm-cli is ready',
      };
    }

    if (mentionsMissingApiKey(loginOutput)) {
      return {
        installed: true,
        configured: false,
        loggedIn: false,
        version,
        message: 'ncm-cli needs configuration. Run ncm-cli configure on the host.',
      };
    }

    return {
      installed: true,
      configured: true,
      loggedIn: false,
      version,
      message: 'ncm-cli is not logged in. Run ncm-cli login on the host.',
    };
  }

  async searchSongs(keyword: string, userInput: string): Promise<NcmTrack[]> {
    const result = await this.runChecked([
      'search',
      'song',
      '--keyword',
      keyword,
      '--userInput',
      userInput,
    ]);

    return parseTracks(result.stdout);
  }

  async getDailyRecommendations(limit = 10): Promise<NcmTrack[]> {
    const result = await this.runChecked(['recommend', 'daily', '--limit', String(limit)]);

    return parseTracks(result.stdout);
  }

  async playSong(song: Pick<NcmTrack, 'encryptedId' | 'originalId'>): Promise<void> {
    await this.runChecked([
      'play',
      '--song',
      '--encrypted-id',
      song.encryptedId,
      '--original-id',
      song.originalId,
    ]);
  }

  private async runChecked(args: string[]): Promise<CommandResult> {
    const result = await this.runner('ncm-cli', args);
    const output = `${result.stdout}\n${result.stderr}`;

    if (result.exitCode === 0) {
      return result;
    }

    if (mentionsMissingApiKey(output)) {
      throw new NcmCliUnavailableError(
        'ncm-cli needs configuration. Run ncm-cli configure on the host.'
      );
    }

    if (mentionsMissingLogin(output)) {
      throw new NcmCliUnavailableError('ncm-cli is not logged in. Run ncm-cli login on the host.');
    }

    throw new NcmCliUnavailableError(output.trim() || 'ncm-cli command failed');
  }
}

function parseTracks(output: string): NcmTrack[] {
  const data = parseJsonObject(output);
  const rawTracks = Array.isArray(data)
    ? data
    : firstArray(data, ['songs', 'data', 'result', 'list', 'tracks']);

  return rawTracks
    .map(normalizeTrack)
    .filter((track): track is NcmTrack => track !== null);
}

function normalizeTrack(raw: Record<string, unknown>): NcmTrack | null {
  const originalId = stringify(raw.originalId ?? raw.original_id ?? raw.id);
  const encryptedId = stringify(raw.encryptedId ?? raw.encrypted_id ?? raw.encryptId ?? raw.songId);
  const title = stringify(raw.name ?? raw.title ?? raw.songName);

  if (!originalId || !encryptedId || !title) {
    return null;
  }

  return {
    title,
    artist: normalizeArtist(raw.artists ?? raw.artist ?? raw.singer),
    album: stringify(raw.album ?? raw.albumName) || undefined,
    encryptedId,
    originalId,
    playable: raw.visible !== false && raw.playable !== false,
    url: `https://music.163.com/#/song?id=${originalId}`,
  };
}

function parseJsonObject(output: string): unknown {
  const trimmed = output.trim();

  if (!trimmed) {
    return [];
  }

  const jsonStart = Math.min(
    ...[trimmed.indexOf('{'), trimmed.indexOf('[')].filter((index) => index >= 0)
  );

  if (!Number.isFinite(jsonStart)) {
    return [];
  }

  try {
    return JSON.parse(trimmed.slice(jsonStart));
  } catch {
    return [];
  }
}

function firstArray(data: unknown, keys: string[]): Record<string, unknown>[] {
  if (!data || typeof data !== 'object') {
    return [];
  }

  for (const key of keys) {
    const value = (data as Record<string, unknown>)[key];
    if (Array.isArray(value)) {
      return value.filter(isRecord);
    }
  }

  return [];
}

function normalizeArtist(value: unknown): string {
  if (Array.isArray(value)) {
    return value
      .map((artist) => {
        if (typeof artist === 'string') return artist;
        if (isRecord(artist)) return stringify(artist.name);
        return '';
      })
      .filter(Boolean)
      .join(', ');
  }

  return stringify(value) || 'Unknown Artist';
}

function firstLine(value: string): string | undefined {
  return value.trim().split(/\r?\n/).find(Boolean);
}

function stringify(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  return String(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isMissingCommand(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && (error as { code?: unknown }).code === 'ENOENT');
}

function mentionsMissingApiKey(output: string): boolean {
  return /api\s*key|appId|privateKey|凭证|没有设置|未配置/i.test(output);
}

function mentionsMissingLogin(output: string): boolean {
  return /请先登录|未登录|未授权|login/i.test(output);
}
