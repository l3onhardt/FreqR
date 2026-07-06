import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RadioWebSocket } from './websocket';
import { useRadioStore } from '../stores/radioStore';

class FakeWebSocket {
  static readonly OPEN = 1;
  static instances: FakeWebSocket[] = [];

  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(readonly url: string) {
    FakeWebSocket.instances.push(this);
  }

  send = vi.fn();
  close = vi.fn();

  emitOpen() {
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.();
  }

  emitMessage(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }

  emitError(error: unknown = new Error('socket failed')) {
    this.onerror?.(error);
  }
}

describe('RadioWebSocket', () => {
  beforeEach(() => {
    FakeWebSocket.instances = [];
    vi.stubGlobal('WebSocket', FakeWebSocket);
    const store = useRadioStore.getState();
    store.setConnectionState('idle');
    store.setSetupRequired(null);
    store.setLastError(null);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('notifies the caller when the socket opens', () => {
    const onOpen = vi.fn();
    const client = new RadioWebSocket();

    client.connect('session-123', { onOpen });
    expect(useRadioStore.getState().connectionState).toBe('connecting');

    FakeWebSocket.instances[0].emitOpen();

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(useRadioStore.getState().connectionState).toBe('connected');
  });

  it('connects directly to the backend websocket during local development', () => {
    const client = new RadioWebSocket();

    client.connect('session-123');

    expect(FakeWebSocket.instances[0].url).toBe(
      'ws://127.0.0.1:3000/api/radio/live/session-123'
    );
  });

  it('stores setup-required messages from the backend', () => {
    const client = new RadioWebSocket();

    client.connect('session-123');
    FakeWebSocket.instances[0].emitMessage({
      type: 'setup_required',
      reason: 'cli_logged_out',
      message: 'Run ncm-cli login on this host.',
    });

    expect(useRadioStore.getState().setupRequired).toEqual({
      reason: 'cli_logged_out',
      message: 'Run ncm-cli login on this host.',
    });
    expect(useRadioStore.getState().djMessage).toBe('Run ncm-cli login on this host.');
  });

  it('stores recoverable backend errors and websocket errors', () => {
    const client = new RadioWebSocket();

    client.connect('session-123');
    FakeWebSocket.instances[0].emitMessage({
      type: 'error',
      code: 'cli_command_failed',
      message: 'ncm-cli command failed.',
      recoverable: true,
    });

    expect(useRadioStore.getState().lastError).toEqual({
      code: 'cli_command_failed',
      message: 'ncm-cli command failed.',
      recoverable: true,
    });

    FakeWebSocket.instances[0].emitError();

    expect(useRadioStore.getState().connectionState).toBe('error');
    expect(useRadioStore.getState().lastError).toEqual({
      code: 'websocket_error',
      message: 'WebSocket connection error.',
      recoverable: true,
    });
  });
});
