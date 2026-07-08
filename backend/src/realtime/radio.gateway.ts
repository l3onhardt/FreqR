import type { RadioSessionService } from '../services/radio-session.service.js';
import type { ClientRadioEvent, RadioAction, ServerRadioEvent } from '../types/radio.js';

interface HandlerContext {
  sessionId: string;
  userId: string;
  send(event: ServerRadioEvent): void;
}

const invalidMessage: ServerRadioEvent = {
  type: 'error',
  code: 'invalid_message',
  message: 'Invalid realtime message',
  recoverable: true,
};

const unsupportedMessage: ServerRadioEvent = {
  type: 'error',
  code: 'unsupported_message',
  message: 'Unsupported realtime message',
  recoverable: true,
};

const playbackPollFailed: ServerRadioEvent = {
  type: 'error',
  code: 'playback_poll_failed',
  message: 'Playback polling failed',
  recoverable: true,
};

interface PlaybackPollOptions {
  intervalMs?: number;
}

interface PlaybackPollingService {
  pollPlayback?: RadioSessionService['pollPlayback'];
}

export function createRadioMessageHandler(service: RadioSessionService, context: HandlerContext) {
  return async (raw: string) => {
    const message = parseClientEvent(raw);
    if (!message.ok) {
      context.send(message.error);
      return;
    }

    switch (message.event.type) {
      case 'ping':
        context.send({ type: 'pong', timestamp: message.event.timestamp });
        return;
      case 'user_request': {
        const result = await service.handleUserRequest(
          context.sessionId,
          context.userId,
          message.event.text
        );
        result.events.forEach((event) => context.send(event));
        return;
      }
      case 'playback_status': {
        const result = await service.handleProgress(context.sessionId, context.userId, message.event);
        result.events.forEach((event) => context.send(event));
        return;
      }
      case 'quick_action': {
        const result = await service.handleAction(context.sessionId, context.userId, message.event);
        result.events.forEach((event) => context.send(event));
        return;
      }
    }
  };
}

export function startPlaybackPolling(
  service: PlaybackPollingService,
  context: HandlerContext,
  options: PlaybackPollOptions = {}
): () => void {
  const pollPlayback = service.pollPlayback?.bind(service);
  if (!pollPlayback) {
    return () => undefined;
  }

  let running = false;
  let stopped = false;
  const intervalMs = options.intervalMs ?? 5_000;

  const poll = async () => {
    if (running || stopped) {
      return;
    }

    running = true;
    try {
      const result = await pollPlayback(context.sessionId, context.userId);
      if (!stopped) {
        result.events.forEach((event) => context.send(event));
      }
    } catch {
      if (!stopped) {
        context.send(playbackPollFailed);
      }
    } finally {
      running = false;
    }
  };

  const timer = globalThis.setInterval(() => {
    void poll();
  }, intervalMs);
  timer.unref?.();

  return () => {
    stopped = true;
    globalThis.clearInterval(timer);
  };
}

type ParseResult =
  | { ok: true; event: ClientRadioEvent }
  | { ok: false; error: ServerRadioEvent };

function parseClientEvent(raw: string): ParseResult {
  let message: unknown;

  try {
    message = JSON.parse(raw);
  } catch {
    return { ok: false, error: invalidMessage };
  }

  if (!isRecord(message) || typeof message.type !== 'string') {
    return { ok: false, error: invalidMessage };
  }

  switch (message.type) {
    case 'ping':
      return typeof message.timestamp === 'number'
        ? { ok: true, event: { type: 'ping', timestamp: message.timestamp } }
        : { ok: false, error: invalidMessage };
    case 'user_request':
      return typeof message.text === 'string' && typeof message.timestamp === 'number'
        ? {
            ok: true,
            event: { type: 'user_request', text: message.text, timestamp: message.timestamp },
          }
        : { ok: false, error: invalidMessage };
    case 'playback_status':
      return isPlaybackStatus(message)
        ? {
            ok: true,
            event: {
              type: 'playback_status',
              playing: message.playing,
              progress: message.progress,
              currentTrackId: message.currentTrackId,
              volume: message.volume,
              timestamp: message.timestamp,
            },
          }
        : { ok: false, error: invalidMessage };
    case 'quick_action':
      return isQuickAction(message)
        ? {
            ok: true,
            event: {
              type: 'quick_action',
              action: message.action,
              timestamp: message.timestamp,
            },
          }
        : { ok: false, error: invalidMessage };
    default:
      return { ok: false, error: unsupportedMessage };
  }
}

function isPlaybackStatus(
  message: Record<string, unknown>
): message is Extract<ClientRadioEvent, { type: 'playback_status' }> {
  return (
    typeof message.playing === 'boolean' &&
    typeof message.progress === 'number' &&
    typeof message.volume === 'number' &&
    typeof message.timestamp === 'number' &&
    (message.currentTrackId === undefined || typeof message.currentTrackId === 'string')
  );
}

function isQuickAction(
  message: Record<string, unknown>
): message is Extract<ClientRadioEvent, { type: 'quick_action' }> {
  return isRadioAction(message.action) && typeof message.timestamp === 'number';
}

function isRadioAction(action: unknown): action is RadioAction {
  return (
    action === 'random' ||
    action === 'skip' ||
    action === 'quiet' ||
    action === 'favorite' ||
    action === 'pause' ||
    action === 'resume' ||
    action === 'previous' ||
    action === 'volume_up' ||
    action === 'volume_down'
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
