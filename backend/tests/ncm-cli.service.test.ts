import { describe, expect, it, vi } from 'vitest';
import {
  NcmCliService,
  NcmCliUnavailableError,
  type CommandRunner,
} from '../src/services/ncm-cli.service.js';

describe('NcmCliService', () => {
  it('reports installed, configured, and logged-in status from ncm-cli checks', async () => {
    const runner = vi.fn<CommandRunner>(async (command, args) => {
      if (command === 'ncm-cli' && args.join(' ') === '--version') {
        return { stdout: '1.2.3\n', stderr: '', exitCode: 0 };
      }

      if (command === 'ncm-cli' && args.join(' ') === 'login --check') {
        return { stdout: '已登录\n', stderr: '', exitCode: 0 };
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

  it('searches songs with CLI flags and user intent context', async () => {
    const runner = vi.fn<CommandRunner>(async () => ({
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
    }));

    const service = new NcmCliService({ runner });
    const result = await service.searchSongs('Pink Floyd', '用户想听 Pink Floyd');

    expect(runner).toHaveBeenCalledWith('ncm-cli', [
      'search',
      'song',
      '--keyword',
      'Pink Floyd',
      '--userInput',
      '用户想听 Pink Floyd',
    ]);
    expect(result).toEqual([
      {
        title: 'Wish You Were Here',
        artist: 'Pink Floyd',
        album: 'Wish You Were Here',
        encryptedId: 'abcdef1234567890abcdef1234567890',
        originalId: '123',
        playable: true,
        url: 'https://music.163.com/#/song?id=123',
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
});
