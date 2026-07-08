import { describe, expect, it, vi } from 'vitest';
import {
  NcmCliCommandError,
  NcmCliSetupError,
  NcmCliService,
  NcmCliUnavailableError,
  ncmCliInvocationForPlatform,
  type CommandRunner,
} from '../src/services/ncm-cli.service.js';

describe('NcmCliService', () => {
  it('uses the npm cmd shim on Windows', () => {
    expect(ncmCliInvocationForPlatform(['--version'], 'win32')).toEqual({
      command: 'cmd.exe',
      args: ['/d', '/s', '/c', 'ncm-cli.cmd', '--version'],
    });
    expect(ncmCliInvocationForPlatform(['--version'], 'linux')).toEqual({
      command: 'ncm-cli',
      args: ['--version'],
    });
  });

  it('reports installed, configured, and logged-in status from ncm-cli checks', async () => {
    const runner = vi.fn<CommandRunner>(async (command, args) => {
      if (command === 'ncm-cli' && args.join(' ') === '--version') {
        return { stdout: '1.2.3\n', stderr: '', exitCode: 0 };
      }

      if (command === 'ncm-cli' && args.join(' ') === 'commands') {
        return { stdout: 'login\nlogin --check\n', stderr: '', exitCode: 0 };
      }

      if (command === 'ncm-cli' && args.join(' ') === 'login --help') {
        return { stdout: 'Usage: ncm-cli login --check --background\n', stderr: '', exitCode: 0 };
      }

      if (command === 'ncm-cli' && args.join(' ') === 'login --check') {
        return { stdout: '已登录\n', stderr: '', exitCode: 0 };
      }

      if (command === 'ncm-cli' && args.join(' ') === 'config list') {
        return { stdout: 'player: mpv (配置文件)\n', stderr: '', exitCode: 0 };
      }

      throw new Error(`unexpected command: ${command} ${args.join(' ')}`);
    });

    const service = new NcmCliService({ runner });

    await expect(service.getStatus()).resolves.toEqual({
      installed: true,
      configured: true,
      loggedIn: true,
      version: '1.2.3',
      message: 'ncm-cli is ready',
    });
  });

  it('returns setup guidance when ncm-cli has no player configured', async () => {
    const runner = vi.fn<CommandRunner>(async (command, args) => {
      if (command === 'ncm-cli' && args.join(' ') === '--version') {
        return { stdout: '0.1.6\n', stderr: '', exitCode: 0 };
      }

      if (command === 'ncm-cli' && args.join(' ') === 'commands') {
        return { stdout: 'login\nlogin --check\nconfig\n', stderr: '', exitCode: 0 };
      }

      if (command === 'ncm-cli' && args.join(' ') === 'login --help') {
        return { stdout: 'Usage: ncm-cli login [options]\n  --check\n', stderr: '', exitCode: 0 };
      }

      if (command === 'ncm-cli' && args.join(' ') === 'login --check') {
        return { stdout: JSON.stringify({ success: true }), stderr: '', exitCode: 0 };
      }

      if (command === 'ncm-cli' && args.join(' ') === 'config list') {
        return { stdout: 'player: (未配置)\n', stderr: '', exitCode: 0 };
      }

      throw new Error(`unexpected command: ${command} ${args.join(' ')}`);
    });

    const service = new NcmCliService({ runner });

    await expect(service.getStatus()).resolves.toEqual({
      installed: true,
      configured: false,
      loggedIn: true,
      version: '0.1.6',
      message: 'ncm-cli needs a player. Install mpv and run ncm-cli config set player mpv.',
    });
  });

  it('recognizes ncm-cli command names when commands output includes descriptions', async () => {
    const runner = vi.fn<CommandRunner>(async (command, args) => {
      if (command === 'ncm-cli' && args.join(' ') === '--version') {
        return { stdout: '0.1.6\n', stderr: '', exitCode: 0 };
      }

      if (command === 'ncm-cli' && args.join(' ') === 'commands') {
        return {
          stdout: [
            'play                      播放音频 URL、歌曲加密 ID 或歌单',
            'state                     查看播放状态',
            'login                     登录网易云音乐',
            '  --check               检查登录状态',
          ].join('\n'),
          stderr: '',
          exitCode: 0,
        };
      }

      if (command === 'ncm-cli' && args.join(' ') === 'login --help') {
        return { stdout: 'Usage: ncm-cli login [options]\n  --check\n', stderr: '', exitCode: 0 };
      }

      if (command === 'ncm-cli' && args.join(' ') === 'login --check') {
        return {
          stdout: JSON.stringify({ success: false, message: '未登录，请执行 ncm-cli login 完成登录' }),
          stderr: '',
          exitCode: 0,
        };
      }

      throw new Error(`unexpected command: ${command} ${args.join(' ')}`);
    });

    const service = new NcmCliService({ runner });

    await expect(service.getStatus()).resolves.toEqual({
      installed: true,
      configured: true,
      loggedIn: false,
      version: '0.1.6',
      message: 'ncm-cli is not logged in. Run ncm-cli login on the host.',
    });
  });

  it('returns setup guidance when ncm-cli is not installed', async () => {
    const runner = vi.fn<CommandRunner>(async () => {
      throw Object.assign(new Error('spawn ncm-cli ENOENT'), { code: 'ENOENT' });
    });

    const service = new NcmCliService({ runner });

    await expect(service.getStatus()).resolves.toEqual({
      installed: false,
      configured: false,
      loggedIn: false,
      message: 'ncm-cli is not installed. Install with npm install -g @music163/ncm-cli.',
    });
  });

  it('distinguishes missing API credentials from missing login', async () => {
    const runner = vi.fn<CommandRunner>(async (command, args) => {
      if (args.join(' ') === '--version') {
        return { stdout: '1.2.3\n', stderr: '', exitCode: 0 };
      }

      if (command === 'ncm-cli' && args.join(' ') === 'commands') {
        return { stdout: 'login\nlogin --check\n', stderr: '', exitCode: 0 };
      }

      if (command === 'ncm-cli' && args.join(' ') === 'login --help') {
        return { stdout: 'Usage: ncm-cli login --check --background\n', stderr: '', exitCode: 0 };
      }

      return {
        stdout: '',
        stderr: 'API key没有设置，请配置 appId 和 privateKey',
        exitCode: 1,
      };
    });

    const service = new NcmCliService({ runner });

    await expect(service.getStatus()).resolves.toEqual({
      installed: true,
      configured: false,
      loggedIn: false,
      version: '1.2.3',
      message: 'ncm-cli needs configuration. Run ncm-cli configure on the host.',
    });
  });

  it('returns unconfigured status when command discovery itself reports missing API credentials', async () => {
    const runner = vi.fn<CommandRunner>(async (command, args) => {
      if (command === 'ncm-cli' && args.join(' ') === '--version') {
        return { stdout: '0.1.5\n', stderr: '', exitCode: 0 };
      }

      return {
        stdout: '',
        stderr: '[错误] API key 未设置，请配置 appId 和 privateKey',
        exitCode: 1,
      };
    });

    const service = new NcmCliService({ runner });

    await expect(service.getStatus()).resolves.toEqual({
      installed: true,
      configured: false,
      loggedIn: false,
      version: '0.1.5',
      message: 'ncm-cli needs configuration. Run ncm-cli configure on the host.',
    });
  });

  it('reports unconfigured status when login check command shape is unavailable', async () => {
    const runner = vi.fn<CommandRunner>(async (_command, args) => {
      if (args.join(' ') === '--version') {
        return { stdout: '1.2.3\n', stderr: '', exitCode: 0 };
      }

      if (args.join(' ') === 'commands') {
        return { stdout: 'search song\n', stderr: '', exitCode: 0 };
      }

      throw new Error(`unexpected args ${args.join(' ')}`);
    });

    const service = new NcmCliService({ runner });

    await expect(service.getStatus()).resolves.toEqual({
      installed: true,
      configured: false,
      loggedIn: false,
      version: '1.2.3',
      message: 'ncm-cli login status command is unavailable. Run ncm-cli configure on the host.',
    });
  });

  it('searches songs with the CLI keyword flag', async () => {
    const runner = vi.fn<CommandRunner>(async (_command, args) => {
      if (args.join(' ') === 'commands') {
        return { stdout: 'search song\n', stderr: '', exitCode: 0 };
      }

      if (args.join(' ') === 'search song --help') {
        return {
          stdout: 'Usage: ncm-cli search song --keyword <keyword>\n',
          stderr: '',
          exitCode: 0,
        };
      }

      return {
        stdout: JSON.stringify({
          songs: [
            {
              name: 'Wish You Were Here',
              originalId: 123,
              encryptedId: 'abcdef1234567890abcdef1234567890',
              artists: ['Pink Floyd'],
              album: 'Wish You Were Here',
              visible: true,
            },
          ],
        }),
        stderr: '',
        exitCode: 0,
      };
    });

    const service = new NcmCliService({ runner });
    const result = await service.searchSongs('Pink Floyd', '用户想听 Pink Floyd');

    expect(runner).toHaveBeenCalledWith('ncm-cli', [
      'search',
      'song',
      '--keyword',
      'Pink Floyd',
    ]);
    expect(result).toEqual([
      {
        title: 'Wish You Were Here',
        artist: 'Pink Floyd',
        album: 'Wish You Were Here',
        encryptedId: 'abcdef1234567890abcdef1234567890',
        originalId: '123',
        playable: true,
        source: 'search',
        url: 'https://music.163.com/#/song?id=123',
      },
    ]);
  });

  it('searches songs from real ncm-cli nested command output', async () => {
    const runner = vi.fn<CommandRunner>(async (_command, args) => {
      if (args.join(' ') === 'commands') {
        return {
          stdout: [
            'search                    搜索命令（歌曲、专辑、歌单、综合）',
            '  song                  搜索歌曲',
          ].join('\n'),
          stderr: '',
          exitCode: 0,
        };
      }

      if (args.join(' ') === 'search song --help') {
        return {
          stdout: 'Usage: ncm-cli search song [options]\n  --keyword <value>\n',
          stderr: '',
          exitCode: 0,
        };
      }

      if (args.join(' ') === 'search song --keyword TEST') {
        return {
          stdout: JSON.stringify({
            data: {
              records: [
                {
                  name: 'TEST',
                  originalId: 1822070830,
                  id: '517BBC85ABCED9D421166DCB739BDA99',
                  artists: [{ name: '邓典果DDG' }],
                  album: { name: 'ALL I DO IS DRILLING' },
                  playFlag: true,
                  visible: true,
                },
              ],
            },
          }),
          stderr: '',
          exitCode: 0,
        };
      }

      throw new Error(`unexpected args ${args.join(' ')}`);
    });

    const service = new NcmCliService({ runner });

    await expect(service.searchSongs('TEST', '用户想听 TEST')).resolves.toEqual([
      {
        title: 'TEST',
        artist: '邓典果DDG',
        album: 'ALL I DO IS DRILLING',
        encryptedId: '517BBC85ABCED9D421166DCB739BDA99',
        originalId: '1822070830',
        playable: true,
        source: 'search',
        url: 'https://music.163.com/#/song?id=1822070830',
      },
    ]);
  });

  it('throws a clear unavailable error when search reports authorization failure', async () => {
    const runner = vi.fn<CommandRunner>(async () => ({
      stdout: '',
      stderr: '请先登录',
      exitCode: 1,
    }));

    const service = new NcmCliService({ runner });

    await expect(service.searchSongs('xxx', '搜索xxx')).rejects.toThrow(NcmCliUnavailableError);
    await expect(service.searchSongs('xxx', '搜索xxx')).rejects.toThrow(
      'ncm-cli is not logged in. Run ncm-cli login on the host.'
    );
  });

  it.each([
    {
      output: { stdout: '', stderr: 'API key没有设置，请配置 appId 和 privateKey', exitCode: 1 },
      reason: 'cli_unconfigured',
    },
    {
      output: { stdout: '', stderr: '请先登录', exitCode: 1 },
      reason: 'cli_logged_out',
    },
  ] as const)('throws setup errors with typed reason $reason', async ({ output, reason }) => {
    const runner = vi.fn<CommandRunner>(async () => output);
    const service = new NcmCliService({ runner });
    const search = service.searchSongs('xxx', '搜索xxx');

    await expect(search).rejects.toThrow(NcmCliSetupError);
    await expect(search).rejects.toMatchObject({
      name: 'NcmCliSetupError',
      reason,
    });
  });

  it('throws setup errors with typed reason cli_missing when ncm-cli is unavailable', async () => {
    const runner = vi.fn<CommandRunner>(async () => {
      throw Object.assign(new Error('spawn ncm-cli ENOENT'), { code: 'ENOENT' });
    });
    const service = new NcmCliService({ runner });
    const search = service.searchSongs('xxx', '搜索xxx');

    await expect(search).rejects.toThrow(NcmCliSetupError);
    await expect(search).rejects.toMatchObject({
      name: 'NcmCliSetupError',
      reason: 'cli_missing',
    });
  });

  it('maps generic nonzero failures to command errors', async () => {
    const runner = vi.fn<CommandRunner>(async () => ({
      stdout: '',
      stderr: 'unexpected cli failure',
      exitCode: 2,
    }));
    const service = new NcmCliService({ runner });
    const search = service.searchSongs('xxx', '搜索xxx');

    await expect(search).rejects.toThrow(NcmCliCommandError);
    await expect(search).rejects.toMatchObject({
      name: 'NcmCliCommandError',
    });
  });

  it('redacts secret-like CLI output from command errors', async () => {
    const runner = vi.fn<CommandRunner>(async () => ({
      stdout: '',
      stderr: 'failed with secret=super-secret and token:abc123',
      exitCode: 2,
    }));
    const service = new NcmCliService({ runner });

    await expect(service.searchSongs('xxx', '搜索xxx')).rejects.toThrow(
      'failed with secret=[redacted] and token:[redacted]'
    );
  });

  it('discovers command capabilities without exposing raw CLI output to callers', async () => {
    const runner = vi.fn<CommandRunner>(async (_command, args) => {
      if (args.join(' ') === 'commands') {
        return { stdout: 'search\nrecommend\nplay\nqueue\nstate\n', stderr: '', exitCode: 0 };
      }

      throw new Error(`unexpected args ${args.join(' ')}`);
    });

    const service = new NcmCliService({ runner });

    await expect(service.getCapabilities()).resolves.toEqual([
      { command: 'search', available: true },
      { command: 'recommend', available: true },
      { command: 'play', available: true },
      { command: 'queue', available: true },
      { command: 'state', available: true },
    ]);
  });

  it('normalizes described and nested command capabilities', async () => {
    const runner = vi.fn<CommandRunner>(async (_command, args) => {
      if (args.join(' ') === 'commands') {
        return {
          stdout: [
            'play                      播放音频 URL、歌曲加密 ID 或歌单',
            '  --song                歌曲模式',
            'search                    搜索命令',
            '  song                  搜索歌曲',
          ].join('\n'),
          stderr: '',
          exitCode: 0,
        };
      }

      throw new Error(`unexpected args ${args.join(' ')}`);
    });

    const service = new NcmCliService({ runner });

    await expect(service.getCapabilities()).resolves.toEqual([
      { command: 'play', available: true },
      { command: 'search', available: true },
      { command: 'search song', available: true },
    ]);
  });

  it('rejects operations when command discovery does not include the requested command', async () => {
    const runner = vi.fn<CommandRunner>(async (_command, args) => {
      if (args.join(' ') === 'commands') {
        return { stdout: 'playlist\nstate\n', stderr: '', exitCode: 0 };
      }

      throw new Error(`unexpected args ${args.join(' ')}`);
    });
    const service = new NcmCliService({ runner });

    await expect(service.searchSongs('Pink Floyd', '搜索 Pink Floyd')).rejects.toThrow(
      'ncm-cli command is not available: search song'
    );
    expect(runner).toHaveBeenCalledTimes(1);
  });

  it('rejects operations when command help does not expose required flags', async () => {
    const runner = vi.fn<CommandRunner>(async (_command, args) => {
      if (args.join(' ') === 'commands') {
        return { stdout: 'search song\n', stderr: '', exitCode: 0 };
      }

      if (args.join(' ') === 'search song --help') {
        return { stdout: 'Usage: ncm-cli search song\n', stderr: '', exitCode: 0 };
      }

      throw new Error(`unexpected args ${args.join(' ')}`);
    });
    const service = new NcmCliService({ runner });

    await expect(service.searchSongs('Pink Floyd', '搜索 Pink Floyd')).rejects.toThrow(
      'ncm-cli command search song is missing required flag --keyword'
    );
  });

  it('adds a track to the ncm-cli queue with encrypted id', async () => {
    const runner = vi.fn<CommandRunner>(async (_command, args) => {
      if (args.join(' ') === 'commands') {
        return { stdout: 'queue add\n', stderr: '', exitCode: 0 };
      }

      if (args.join(' ') === 'queue add --help') {
        return { stdout: 'Usage: ncm-cli queue add --encrypted-id <id>\n', stderr: '', exitCode: 0 };
      }

      return { stdout: 'ok', stderr: '', exitCode: 0 };
    });
    const service = new NcmCliService({ runner });

    await service.addToQueue({ encryptedId: 'encrypted-time', originalId: '1002' });

    expect(runner).toHaveBeenCalledWith('ncm-cli', [
      'queue',
      'add',
      '--encrypted-id',
      'encrypted-time',
    ]);
  });

  it('starts play commands through a nonblocking runner', async () => {
    const runner = vi.fn<CommandRunner>(async (_command, args) => {
      if (args.join(' ') === 'commands') {
        return { stdout: 'play\n', stderr: '', exitCode: 0 };
      }

      if (args.join(' ') === 'play --help') {
        return {
          stdout: 'Usage: ncm-cli play --song --encrypted-id <id> --original-id <id>\n',
          stderr: '',
          exitCode: 0,
        };
      }

      if (args.join(' ') === 'config list') {
        return { stdout: 'player: mpv (配置文件)\n', stderr: '', exitCode: 0 };
      }

      throw new Error(`blocking runner should not receive ${args.join(' ')}`);
    });
    const playRunner = vi.fn(async () => undefined);
    const service = new NcmCliService({ runner, playRunner });

    await service.playSong({ encryptedId: 'encrypted-time', originalId: '1002' });

    expect(playRunner).toHaveBeenCalledWith('ncm-cli', [
      'play',
      '--song',
      '--encrypted-id',
      'encrypted-time',
      '--original-id',
      '1002',
    ]);
  });

  it('delegates previous-track and volume controls to ncm-cli', async () => {
    const runner = vi.fn<CommandRunner>(async (_command, args) => {
      if (args.join(' ') === 'commands') {
        return { stdout: 'prev\nvolume\n', stderr: '', exitCode: 0 };
      }

      return { stdout: 'ok', stderr: '', exitCode: 0 };
    });
    const service = new NcmCliService({ runner });

    await service.previous();
    await service.setVolume(77);

    expect(runner).toHaveBeenCalledWith('ncm-cli', ['prev']);
    expect(runner).toHaveBeenCalledWith('ncm-cli', ['volume', '77']);
  });

  it('parses playback state from JSON output', async () => {
    const runner = vi.fn<CommandRunner>(async (_command, args) => {
      if (args.join(' ') === 'commands') {
        return { stdout: 'state\n', stderr: '', exitCode: 0 };
      }

      return {
        stdout: JSON.stringify({ playing: true, progress: 0.42, volume: 80 }),
        stderr: '',
        exitCode: 0,
      };
    });
    const service = new NcmCliService({ runner });

    await expect(service.getPlaybackState()).resolves.toEqual({
      playing: true,
      progress: 0.42,
      volume: 80,
    });
  });

  it('parses real nested ncm-cli playback state output', async () => {
    const runner = vi.fn<CommandRunner>(async (_command, args) => {
      if (args.join(' ') === 'commands') {
        return { stdout: 'state\n', stderr: '', exitCode: 0 };
      }

      return {
        stdout: JSON.stringify({
          success: true,
          state: {
            status: 'playing',
            position: 30,
            duration: 120,
            volume: 80,
          },
        }),
        stderr: '',
        exitCode: 0,
      };
    });
    const service = new NcmCliService({ runner });

    await expect(service.getPlaybackState()).resolves.toEqual({
      playing: true,
      progress: 0.25,
      volume: 80,
    });
  });

  it('throws quota errors without retrying command chains', async () => {
    const runner = vi.fn<CommandRunner>(async () => ({
      stdout: '',
      stderr: '请求总量超限',
      exitCode: 1,
    }));
    const service = new NcmCliService({ runner });

    await expect(service.searchSongs('xxx', '搜索xxx')).rejects.toMatchObject({
      name: 'NcmCliQuotaError',
    });
    expect(runner).toHaveBeenCalledTimes(1);
  });
});
