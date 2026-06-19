import { describe, expect, it, vi } from 'vitest';
import { createRadioMessageHandler } from '../src/realtime/radio.gateway.js';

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

    expect(service.handleProgress).toHaveBeenCalledWith('session-1', message);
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
});
