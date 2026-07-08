import { describe, expect, it, vi } from 'vitest';
import Fastify from 'fastify';
import websocketPlugin from '../src/plugins/websocket.js';
import {
  createRadioMessageHandler,
  startPlaybackPolling,
} from '../src/realtime/radio.gateway.js';
import radioRoutes from '../src/routes/radio.js';

interface TestWebSocket {
  send(message: string): void;
  terminate(): void;
  once(event: 'message', listener: (message: { toString(): string }) => void): TestWebSocket;
  once(event: 'error', listener: (error: Error) => void): TestWebSocket;
}

describe('radio realtime gateway', () => {
  it('responds to ping with pong', async () => {
    const service = {};
    const send = vi.fn();
    const handler = createRadioMessageHandler(service as any, {
      sessionId: 'session-1',
      userId: 'user-1',
      send,
    });

    await handler(JSON.stringify({ type: 'ping', timestamp: 123 }));

    expect(send).toHaveBeenCalledWith({ type: 'pong', timestamp: 123 });
  });

  it('routes user_request messages to the session service', async () => {
    const service = {
      handleUserRequest: vi.fn(async () => ({
        events: [{ type: 'dj_speak', text: '好。' }],
      })),
    };
    const send = vi.fn();
    const handler = createRadioMessageHandler(service as any, {
      sessionId: 'session-1',
      userId: 'user-1',
      send,
    });

    await handler(JSON.stringify({ type: 'user_request', text: '放点歌', timestamp: 123 }));

    expect(service.handleUserRequest).toHaveBeenCalledWith('session-1', 'user-1', '放点歌');
    expect(send).toHaveBeenCalledWith({ type: 'dj_speak', text: '好。' });
  });

  it('routes playback_status messages to the session service', async () => {
    const service = {
      handleProgress: vi.fn(async () => ({
        events: [{ type: 'dj_speak', text: '下一首来了。' }],
      })),
    };
    const send = vi.fn();
    const handler = createRadioMessageHandler(service as any, {
      sessionId: 'session-1',
      userId: 'user-1',
      send,
    });
    const message = {
      type: 'playback_status',
      playing: true,
      progress: 0.9,
      volume: 1,
      timestamp: 123,
    };

    await handler(JSON.stringify(message));

    expect(service.handleProgress).toHaveBeenCalledWith('session-1', 'user-1', message);
    expect(send).toHaveBeenCalledWith({ type: 'dj_speak', text: '下一首来了。' });
  });

  it('routes quick_action messages to the session service', async () => {
    const service = {
      handleAction: vi.fn(async () => ({
        events: [{ type: 'dj_speak', text: '切歌。' }],
      })),
    };
    const send = vi.fn();
    const handler = createRadioMessageHandler(service as any, {
      sessionId: 'session-1',
      userId: 'user-1',
      send,
    });
    const message = { type: 'quick_action', action: 'skip', timestamp: 123 };

    await handler(JSON.stringify(message));

    expect(service.handleAction).toHaveBeenCalledWith('session-1', 'user-1', message);
    expect(send).toHaveBeenCalledWith({ type: 'dj_speak', text: '切歌。' });
  });

  it('accepts previous and volume quick_action messages', async () => {
    const service = {
      handleAction: vi.fn(async () => ({
        events: [{ type: 'dj_speak', text: 'ok' }],
      })),
    };
    const send = vi.fn();
    const handler = createRadioMessageHandler(service as any, {
      sessionId: 'session-1',
      userId: 'user-1',
      send,
    });

    await handler(JSON.stringify({ type: 'quick_action', action: 'previous', timestamp: 123 }));
    await handler(JSON.stringify({ type: 'quick_action', action: 'volume_up', timestamp: 124 }));
    await handler(JSON.stringify({ type: 'quick_action', action: 'volume_down', timestamp: 125 }));

    expect(service.handleAction).toHaveBeenCalledTimes(3);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('emits recoverable errors for invalid messages', async () => {
    const send = vi.fn();
    const handler = createRadioMessageHandler({} as any, {
      sessionId: 'session-1',
      userId: 'user-1',
      send,
    });

    await handler('{bad json');

    expect(send).toHaveBeenCalledWith({
      type: 'error',
      code: 'invalid_message',
      message: 'Invalid realtime message',
      recoverable: true,
    });
  });

  it('emits recoverable errors for malformed realtime events', async () => {
    const send = vi.fn();
    const handler = createRadioMessageHandler({} as any, {
      sessionId: 'session-1',
      userId: 'user-1',
      send,
    });

    await handler(JSON.stringify({ type: 'ping' }));

    expect(send).toHaveBeenCalledWith({
      type: 'error',
      code: 'invalid_message',
      message: 'Invalid realtime message',
      recoverable: true,
    });
  });

  it('emits recoverable errors for unsupported messages', async () => {
    const send = vi.fn();
    const handler = createRadioMessageHandler({} as any, {
      sessionId: 'session-1',
      userId: 'user-1',
      send,
    });

    await handler(JSON.stringify({ type: 'volume_changed', volume: 0.5 }));

    expect(send).toHaveBeenCalledWith({
      type: 'error',
      code: 'unsupported_message',
      message: 'Unsupported realtime message',
      recoverable: true,
    });
  });

  it('polls host playback state and sends emitted events', async () => {
    vi.useFakeTimers();
    const service = {
      pollPlayback: vi.fn(async () => ({
        events: [{ type: 'dj_speak', text: 'next', source: 'fallback' }],
      })),
    };
    const send = vi.fn();

    const stop = startPlaybackPolling(service as any, {
      sessionId: 'session-1',
      userId: 'user-1',
      send,
    }, { intervalMs: 10 });

    await vi.advanceTimersByTimeAsync(10);
    stop();
    vi.useRealTimers();

    expect(service.pollPlayback).toHaveBeenCalledWith('session-1', 'user-1');
    expect(send).toHaveBeenCalledWith({ type: 'dj_speak', text: 'next', source: 'fallback' });
  });
});

describe('radio websocket route', () => {
  it('upgrades /api/radio/live/:sessionId and routes messages through the injected service', async () => {
    const service = {
      handleUserRequest: vi.fn(async () => ({
        events: [{ type: 'dj_speak', text: '好。' }],
      })),
    };
    const app = await startRadioWebsocketApp(service);
    let socket: TestWebSocket | undefined;

    try {
      socket = (await app.injectWS('/api/radio/live/session-1')) as TestWebSocket;
      const nextMessage = waitForMessage(socket);

      socket.send(JSON.stringify({ type: 'user_request', text: '放点歌', timestamp: 123 }));

      expect(JSON.parse(await nextMessage)).toEqual({ type: 'dj_speak', text: '好。' });
      expect(service.handleUserRequest).toHaveBeenCalledWith(
        'session-1',
        'user-1',
        '放点歌'
      );
    } finally {
      socket?.terminate();
      await app.close();
    }
  });

  it('emits a recoverable error when route message handling rejects', async () => {
    const service = {
      handleUserRequest: vi.fn(async () => {
        throw new Error('session failed');
      }),
    };
    const app = await startRadioWebsocketApp(service);
    let socket: TestWebSocket | undefined;

    try {
      socket = (await app.injectWS('/api/radio/live/session-1')) as TestWebSocket;
      const nextMessage = waitForMessage(socket);

      socket.send(JSON.stringify({ type: 'user_request', text: '放点歌', timestamp: 123 }));

      expect(JSON.parse(await nextMessage)).toEqual({
        type: 'error',
        code: 'realtime_handler_failed',
        message: 'Realtime handler failed',
        recoverable: true,
      });
    } finally {
      socket?.terminate();
      await app.close();
    }
  });

  it('returns a safe realtime error when the authenticated user does not own the session', async () => {
    const service = {
      handleUserRequest: vi.fn(async () => ({
        events: [
          {
            type: 'error',
            code: 'session_not_found',
            message: 'Session not found',
            recoverable: false,
          },
        ],
      })),
    };
    const app = await startRadioWebsocketApp(service);
    let socket: TestWebSocket | undefined;

    try {
      socket = (await app.injectWS('/api/radio/live/other-session')) as TestWebSocket;
      const nextMessage = waitForMessage(socket);

      socket.send(JSON.stringify({ type: 'user_request', text: '放点歌', timestamp: 123 }));

      expect(JSON.parse(await nextMessage)).toEqual({
        type: 'error',
        code: 'session_not_found',
        message: 'Session not found',
        recoverable: false,
      });
      expect(service.handleUserRequest).toHaveBeenCalledWith('other-session', 'user-1', '放点歌');
    } finally {
      socket?.terminate();
      await app.close();
    }
  });
});

async function startRadioWebsocketApp(sessionService: unknown) {
  const app = Fastify();

  app.decorate('authenticate', async (request: any) => {
    request.user = { sub: 'user-1', email: 'user-1@example.test' };
  });
  await app.register(websocketPlugin);
  await app.register(radioRoutes, { prefix: '/api/radio', sessionService: sessionService as any });
  await app.ready();

  return app;
}

function waitForMessage(socket: TestWebSocket): Promise<string> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error('Timed out waiting for websocket message')),
      1_000
    );

    socket.once('message', (message) => {
      clearTimeout(timeout);
      resolve(message.toString());
    });
    socket.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
  });
}
