/**
 * Radio Page
 *
 * Main application interface for the local-first radio harness.
 */

import { useEffect } from 'react';
import DJCard from '../components/radio/DJCard';
import PlayerCard from '../components/radio/PlayerCard';
import InputArea from '../components/radio/InputArea';
import { radioWS } from '../services/websocket';
import { useRadioStore } from '../stores/radioStore';
import { apiUrl } from '../services/apiBase';
import {
  createSessionRequestInit,
  extractSessionFromCreateSessionResponse,
  extractSessionIdFromCreateSessionResponse,
  type CreateSessionResponse,
  type MusicStatusResponse,
  toNcmCliStatusMessage,
} from '../services/radioContract';
import type { RadioQuickAction } from '../services/types';
import styles from './RadioPage.module.css';

function RadioPage() {
  const session = useRadioStore((state) => state.session);
  const connectionState = useRadioStore((state) => state.connectionState);
  const setupRequired = useRadioStore((state) => state.setupRequired);
  const lastError = useRadioStore((state) => state.lastError);
  const setSession = useRadioStore((state) => state.setSession);
  const updateDJMessage = useRadioStore((state) => state.updateDJMessage);
  const setSetupRequired = useRadioStore((state) => state.setSetupRequired);
  const setLastError = useRadioStore((state) => state.setLastError);
  const setConnectionState = useRadioStore((state) => state.setConnectionState);

  useEffect(() => {
    let cancelled = false;

    const loadMusicStatus = async () => {
      try {
        const response = await fetch(apiUrl('/api/music/status'), {
          credentials: 'include',
        });

        if (!response.ok) {
          return;
        }

        const data = (await response.json()) as MusicStatusResponse;
        const setupMessage = toNcmCliStatusMessage(data.status);

        if (cancelled) {
          return;
        }

        if (setupMessage) {
          setSetupRequired({
            reason: toSetupReason(data.status),
            message: setupMessage,
          });
          updateDJMessage(setupMessage);
        } else {
          setSetupRequired(null);
        }
      } catch (error) {
        console.warn('Failed to load music status:', error);
      }
    };

    const initSession = async () => {
      try {
        setConnectionState('connecting');
        void loadMusicStatus();

        const response = await fetch(apiUrl('/api/radio/sessions'), createSessionRequestInit());

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`Failed to create session (${response.status}): ${errorText}`);
        }

        const data = (await response.json()) as CreateSessionResponse;
        const createdSession = extractSessionFromCreateSessionResponse(data);
        const sessionId = extractSessionIdFromCreateSessionResponse(data);

        if (cancelled) {
          return;
        }

        if (!sessionId) {
          throw new Error('No session ID received');
        }

        setSession(createdSession);
        radioWS.connect(sessionId);
      } catch (error) {
        if (cancelled) {
          return;
        }

        console.error('Failed to initialize session:', error);
        setConnectionState('error');
        setLastError({
          code: 'session_init_failed',
          message: error instanceof Error ? error.message : 'Failed to initialize radio session.',
          recoverable: true,
        });
      }
    };

    void initSession();

    return () => {
      cancelled = true;
      radioWS.disconnect();
    };
  }, [setConnectionState, setLastError, setSession, setSetupRequired, updateDJMessage]);

  const handleSubmit = (text: string) => {
    if (connectionState === 'connected') {
      radioWS.sendUserRequest(text);
    } else {
      console.warn('WebSocket not connected, cannot send message');
    }
  };

  const handleQuickAction = (action: string) => {
    const actionMap: Record<string, RadioQuickAction> = {
      random: 'random',
      skip: 'skip',
      quiet: 'quiet',
      favorites: 'favorite',
      pause: 'pause',
      resume: 'resume',
      previous: 'previous',
      volume_up: 'volume_up',
      volume_down: 'volume_down',
    };

    const mappedAction = actionMap[action];
    if (mappedAction && connectionState === 'connected') {
      radioWS.sendQuickAction(mappedAction);
    } else {
      console.warn('Invalid action or WebSocket not connected:', action);
    }
  };

  const isDisabled =
    connectionState !== 'connected' ||
    Boolean(setupRequired) ||
    session?.status === 'setup_required';
  const connectionLabel = toConnectionLabel(connectionState);

  return (
    <div className={styles.radioPage}>
      <div className={styles.container}>
        <div className={styles.header}>
          <h1 className={styles.logo}>
            Freq<span className={styles.highlight}>Radio</span>
          </h1>
          <div className={styles.statusGroup}>
            <div className={styles.statusBadge}>Host NetEase AI DJ</div>
            {connectionLabel && <div className={styles.statusBadge}>{connectionLabel}</div>}
            {setupRequired && (
              <div className={`${styles.statusBadge} ${styles.warning}`} title={setupRequired.message}>
                {setupRequired.message}
              </div>
            )}
            {lastError && (
              <div className={`${styles.statusBadge} ${styles.error}`} title={lastError.message}>
                {lastError.message}
              </div>
            )}
          </div>
        </div>

        <div className={styles.grid}>
          <div className={styles.djSection}>
            <DJCard />
          </div>

          <div className={styles.playerSection}>
            <PlayerCard onQuickAction={handleQuickAction} />
          </div>

          <div className={styles.inputSection}>
            <InputArea
              onSubmit={handleSubmit}
              onQuickAction={handleQuickAction}
              disabled={isDisabled}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function toSetupReason(status: MusicStatusResponse['status']) {
  if (!status.installed) return 'cli_missing' as const;
  if (!status.configured) return 'cli_unconfigured' as const;
  return 'cli_logged_out' as const;
}

function toConnectionLabel(state: ReturnType<typeof useRadioStore.getState>['connectionState']) {
  if (state === 'idle' || state === 'connected') return null;
  if (state === 'connecting') return 'Connecting';
  if (state === 'reconnecting') return 'Reconnecting';
  if (state === 'disconnected') return 'Disconnected';
  return 'Connection error';
}

export default RadioPage;
