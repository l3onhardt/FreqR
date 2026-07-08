import { execFile, spawn } from 'node:child_process';
import type {
  CliCapability,
  NcmCliStatus,
  PlaybackState,
  Playlist,
  Track,
} from '../types/music.js';

export interface CommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export type CommandRunner = (command: string, args: string[]) => Promise<CommandResult>;
export type FireAndForgetCommandRunner = (command: string, args: string[]) => Promise<void>;

export type { NcmCliStatus };
export type NcmTrack = Track;
export type NcmPlaylist = Playlist;

export interface NcmMusicPort {
  getStatus(): Promise<NcmCliStatus>;
  getCapabilities?(): Promise<CliCapability[]>;
  getDailyRecommendations?(limit?: number): Promise<NcmTrack[]>;
  searchSongs?(keyword: string, userInput: string): Promise<NcmTrack[]>;
  playSong(song: Pick<NcmTrack, 'encryptedId' | 'originalId'>): Promise<void>;
}

interface NcmCliServiceOptions {
  runner?: CommandRunner;
  playRunner?: FireAndForgetCommandRunner;
}

export class NcmCliUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NcmCliUnavailableError';
  }
}

export class NcmCliSetupError extends NcmCliUnavailableError {
  constructor(
    message: string,
    readonly reason: 'cli_missing' | 'cli_unconfigured' | 'cli_logged_out'
  ) {
    super(message);
    this.name = 'NcmCliSetupError';
  }
}

export class NcmCliQuotaError extends NcmCliUnavailableError {
  constructor(message = 'ncm-cli quota exceeded') {
    super(message);
    this.name = 'NcmCliQuotaError';
  }
}

export class NcmCliCommandError extends NcmCliUnavailableError {
  constructor(message: string) {
    super(message);
    this.name = 'NcmCliCommandError';
  }
}

const defaultRunner: CommandRunner = (command, args) =>
  new Promise((resolve, reject) => {
    const invocation = toExecutableInvocation(command, args);
    execFile(invocation.command, invocation.args, { timeout: 20_000 }, (error, stdout, stderr) => {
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

const defaultFireAndForgetRunner: FireAndForgetCommandRunner = async (command, args) => {
  const invocation = toExecutableInvocation(command, args);
  const child = spawn(invocation.command, invocation.args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
};

const PLAYER_SETUP_MESSAGE =
  'ncm-cli needs a player. Install mpv and run ncm-cli config set player mpv.';

export function ncmCliInvocationForPlatform(
  args: string[],
  platform = process.platform
): { command: string; args: string[] } {
  if (platform === 'win32') {
    return { command: 'cmd.exe', args: ['/d', '/s', '/c', 'ncm-cli.cmd', ...args] };
  }

  return { command: 'ncm-cli', args };
}

function toExecutableInvocation(command: string, args: string[]): { command: string; args: string[] } {
  return command === 'ncm-cli' ? ncmCliInvocationForPlatform(args) : { command, args };
}

export class NcmCliService {
  private readonly runner: CommandRunner;
  private readonly playRunner: FireAndForgetCommandRunner;
  private commandTree: Set<string> | null = null;
  private readonly commandHelp = new Map<string, string>();

  constructor(options: NcmCliServiceOptions = {}) {
    this.runner = options.runner ?? defaultRunner;
    this.playRunner = options.playRunner ?? defaultFireAndForgetRunner;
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
    try {
      await this.assertCommand('login', ['--check']);
    } catch (error) {
      if (error instanceof NcmCliSetupError && error.reason === 'cli_unconfigured') {
        return {
          installed: true,
          configured: false,
          loggedIn: false,
          version,
          message: 'ncm-cli needs configuration. Run ncm-cli configure on the host.',
        };
      }

      if (error instanceof NcmCliCommandError) {
        return {
          installed: true,
          configured: false,
          loggedIn: false,
          version,
          message:
            'ncm-cli login status command is unavailable. Run ncm-cli configure on the host.',
        };
      }

      throw error;
    }

    const loginResult = await this.runner('ncm-cli', ['login', '--check']);
    const loginOutput = `${loginResult.stdout}\n${loginResult.stderr}`;
    const loginStatus = parseJsonObject(loginResult.stdout);

    if (isRecord(loginStatus) && loginStatus.success === false) {
      return {
        installed: true,
        configured: true,
        loggedIn: false,
        version,
        message: 'ncm-cli is not logged in. Run ncm-cli login on the host.',
      };
    }

    if (loginResult.exitCode === 0) {
      if (!(await this.hasConfiguredPlayer())) {
        return {
          installed: true,
          configured: false,
          loggedIn: true,
          version,
          message: PLAYER_SETUP_MESSAGE,
        };
      }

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

  async getCapabilities(): Promise<CliCapability[]> {
    const result = await this.runChecked(['commands']);

    return [...parseCommandTree(result.stdout)].map((command) => ({ command, available: true }));
  }

  async searchSongs(keyword: string, userInput: string): Promise<NcmTrack[]> {
    void userInput;
    await this.assertCommand('search song', ['--keyword']);
    const result = await this.runChecked(['search', 'song', '--keyword', keyword]);

    return parseTracks(result.stdout, 'search');
  }

  async getDailyRecommendations(limit = 10): Promise<NcmTrack[]> {
    await this.assertCommand('recommend daily', ['--limit']);
    const result = await this.runChecked(['recommend', 'daily', '--limit', String(limit)]);

    return parseTracks(result.stdout, 'daily');
  }

  async playSong(song: Pick<NcmTrack, 'encryptedId' | 'originalId'>): Promise<void> {
    await this.assertCommand('play', ['--song', '--encrypted-id', '--original-id']);
    await this.assertPlayerConfigured();
    await this.playRunner('ncm-cli', [
      'play',
      '--song',
      '--encrypted-id',
      song.encryptedId,
      '--original-id',
      song.originalId,
    ]);
  }

  async addToQueue(track: Pick<Track, 'encryptedId' | 'originalId'>): Promise<void> {
    await this.assertCommand('queue add', ['--encrypted-id']);
    await this.runChecked(['queue', 'add', '--encrypted-id', track.encryptedId]);
  }

  async pause(): Promise<void> {
    await this.assertCommand('pause');
    await this.runChecked(['pause']);
  }

  async resume(): Promise<void> {
    await this.assertCommand('resume');
    await this.runChecked(['resume']);
  }

  async previous(): Promise<void> {
    await this.assertCommand('prev');
    await this.runChecked(['prev']);
  }

  async setVolume(level: number): Promise<void> {
    await this.assertCommand('volume');
    await this.runChecked(['volume', String(clampVolume(level))]);
  }

  async favorite(track: Pick<Track, 'encryptedId' | 'originalId'>): Promise<void> {
    await this.assertCommand('like song', ['--encrypted-id']);
    await this.runChecked(['like', 'song', '--encrypted-id', track.encryptedId]);
  }

  async getPlaybackState(): Promise<PlaybackState> {
    await this.assertCommand('state');
    const result = await this.runChecked(['state']);
    const parsed = parseJsonObject(result.stdout);

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { playing: false, progress: 0 };
    }

    const parsedRecord = parsed as Record<string, unknown>;
    const state = isRecord(parsedRecord.state) ? parsedRecord.state : parsedRecord;

    return {
      playing: state.playing === true || state.status === 'playing',
      progress: playbackProgress(state),
      volume: typeof state.volume === 'number' ? state.volume : undefined,
    };
  }

  private async runChecked(args: string[]): Promise<CommandResult> {
    let result: CommandResult;

    try {
      result = await this.runner('ncm-cli', args);
    } catch (error) {
      if (isMissingCommand(error)) {
        throw new NcmCliSetupError(
          'ncm-cli is not installed. Install with npm install -g @music163/ncm-cli.',
          'cli_missing'
        );
      }

      throw error;
    }

    const output = `${result.stdout}\n${result.stderr}`;

    if (result.exitCode === 0) {
      return result;
    }

    if (/请求总量超限|quota/i.test(output)) {
      throw new NcmCliQuotaError(output.trim() || undefined);
    }

    if (mentionsMissingApiKey(output)) {
      throw new NcmCliSetupError(
        'ncm-cli needs configuration. Run ncm-cli configure on the host.',
        'cli_unconfigured'
      );
    }

    if (mentionsMissingLogin(output)) {
      throw new NcmCliSetupError(
        'ncm-cli is not logged in. Run ncm-cli login on the host.',
        'cli_logged_out'
      );
    }

    throw new NcmCliCommandError(redactSecretLikeContent(output.trim()) || 'ncm-cli command failed');
  }

  private async assertCommand(commandPath: string, requiredFlags: string[] = []): Promise<void> {
    const commands = await this.loadCommandTree();
    if (!commands.has(commandPath) && !hasCommandPath(commands, commandPath)) {
      throw new NcmCliCommandError(`ncm-cli command is not available: ${commandPath}`);
    }

    if (requiredFlags.length === 0) {
      return;
    }

    const help = await this.loadHelp(commandPath);
    for (const flag of requiredFlags) {
      if (!help.includes(flag)) {
        throw new NcmCliCommandError(
          `ncm-cli command ${commandPath} is missing required flag ${flag}`
        );
      }
    }
  }

  private async loadCommandTree(): Promise<Set<string>> {
    if (this.commandTree) {
      return this.commandTree;
    }

    const result = await this.runChecked(['commands']);
    this.commandTree = parseCommandTree(result.stdout);

    return this.commandTree;
  }

  private async loadHelp(commandPath: string): Promise<string> {
    const cached = this.commandHelp.get(commandPath);
    if (cached !== undefined) {
      return cached;
    }

    const result = await this.runChecked([...commandPath.split(' '), '--help']);
    const help = `${result.stdout}\n${result.stderr}`;
    this.commandHelp.set(commandPath, help);

    return help;
  }

  private async assertPlayerConfigured(): Promise<void> {
    if (await this.hasConfiguredPlayer()) {
      return;
    }

    throw new NcmCliSetupError(PLAYER_SETUP_MESSAGE, 'cli_unconfigured');
  }

  private async hasConfiguredPlayer(): Promise<boolean> {
    const result = await this.runChecked(['config', 'list']);
    const output = `${result.stdout}\n${result.stderr}`;
    const player = output.match(/^player:\s*(.+)$/im)?.[1]?.trim();

    return Boolean(player && !/未配置|unconfigured|not configured/i.test(player));
  }
}

function hasCommandPath(commands: Set<string>, commandPath: string): boolean {
  const parts = commandPath.split(' ');

  return parts.every((_, index) => commands.has(parts.slice(0, index + 1).join(' ')));
}

function parseCommandTree(output: string): Set<string> {
  const commands = new Set<string>();
  let currentParent: string | null = null;

  for (const line of output.split(/\r?\n/)) {
    const normalized = line
      .replace(/[├└│─┬]+/g, ' ')
      .replace(/^\s*[-*]\s*/, '')
      .trim()
      .replace(/\s+/g, ' ');

    if (!normalized || normalized.startsWith('Usage:') || normalized.startsWith('--')) {
      continue;
    }

    const command = line
      .trim()
      .split(/\s{2,}/)[0]
      .replace(/\s+[<[].*$/, '')
      .trim();

    if (command && !command.startsWith('--')) {
      if (/^\s/.test(line) && currentParent) {
        commands.add(`${currentParent} ${command}`);
      } else {
        currentParent = command;
        commands.add(command);
      }
    }
  }

  return commands;
}

function parseTracks(output: string, source: Track['source']): NcmTrack[] {
  const data = parseJsonObject(output);
  const rawTracks = Array.isArray(data)
    ? data
    : firstArray(data, ['songs', 'records', 'data', 'result', 'list', 'tracks']);

  return rawTracks
    .map((track) => normalizeTrack(track, source))
    .filter((track): track is NcmTrack => track !== null);
}

function normalizeTrack(raw: Record<string, unknown>, source: Track['source']): NcmTrack | null {
  const originalId = stringify(raw.originalId ?? raw.original_id ?? raw.id);
  const encryptedId = stringify(
    raw.encryptedId ?? raw.encrypted_id ?? raw.encryptId ?? raw.id ?? raw.songId
  );
  const title = stringify(raw.name ?? raw.title ?? raw.songName);
  const album = isRecord(raw.album)
    ? stringify(raw.album.name)
    : stringify(raw.album ?? raw.albumName);

  if (!originalId || !encryptedId || !title) {
    return null;
  }

  return {
    title,
    artist: normalizeArtist(raw.artists ?? raw.artist ?? raw.singer),
    album: album || undefined,
    encryptedId,
    originalId,
    playable: raw.visible !== false && raw.playable !== false && raw.playFlag !== false,
    source,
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

    if (isRecord(value)) {
      const nested = firstArray(value, keys);
      if (nested.length > 0) {
        return nested;
      }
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

function clampVolume(level: number): number {
  if (!Number.isFinite(level)) {
    return 70;
  }

  return Math.min(100, Math.max(0, Math.round(level)));
}

function playbackProgress(state: Record<string, unknown>): number {
  if (typeof state.progress === 'number') {
    return clampProgress(state.progress);
  }

  if (typeof state.position === 'number' && typeof state.duration === 'number' && state.duration > 0) {
    return clampProgress(state.position / state.duration);
  }

  return 0;
}

function clampProgress(progress: number): number {
  if (!Number.isFinite(progress)) {
    return 0;
  }

  return Math.min(1, Math.max(0, progress));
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

function redactSecretLikeContent(message: string): string {
  return message
    .replace(/\b(password|passwd|pwd|token|secret|private[-_ ]?key|appId)(=|:)\S+/gi, '$1$2[redacted]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [redacted]');
}
