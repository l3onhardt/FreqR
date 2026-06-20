import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RadioWebSocket } from './websocket';

class FakeWebSocket {
  static readonly OPEN = 1;
  static instances: FakeWebSocket[] = [];

  readyState = 0;
  onopen: (() => void) | null = null;

  constructor(readonly url: string) {
    FakeWebSocket.instances.push(this);
  }

  send = vi.fn();
  close = vi.fn();

  emitOpen() {
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.();
  }
}

describe('RadioWebSocket', () => {
  beforeEach(() => {
    FakeWebSocket.instances = [];
    vi.stubGlobal('WebSocket', FakeWebSocket);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('notifies the caller when the socket opens', () => {
    const onOpen = vi.fn();
    const client = new RadioWebSocket();

    client.connect('session-123', { onOpen });
    FakeWebSocket.instances[0].emitOpen();

    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('connects directly to the backend websocket during local development', () => {
    const client = new RadioWebSocket();

    client.connect('session-123');

    expect(FakeWebSocket.instances[0].url).toBe(
      'ws://127.0.0.1:3000/api/radio/live/session-123'
    );
  });
});
