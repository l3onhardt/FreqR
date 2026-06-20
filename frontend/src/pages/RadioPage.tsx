/**
 * Radio Page
 *
 * Main application interface.
 * Contains DJCard (DJ avatar), PlayerCard (music player), and InputArea (message input).
 * Manages WebSocket connection and user interactions.
 */

import { useEffect, useState } from 'react';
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
import styles from './RadioPage.module.css';

function RadioPage() {
  const [isConnecting, setIsConnecting] = useState(true);
  const [isConnected, setIsConnected] = useState(false);
  const [musicSetupMessage, setMusicSetupMessage] = useState<string | null>(null);
  const session = useRadioStore((state) => state.session);
  const setSession = useRadioStore((state) => state.setSession);
  const updateDJMessage = useRadioStore((state) => state.updateDJMessage);

  // Initialize WebSocket connection on mount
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

        setMusicSetupMessage(setupMessage);
        if (setupMessage) {
          updateDJMessage(setupMessage);
        }
      } catch (error) {
        console.warn('Failed to load music status:', error);
      }
    };

    // Create or resume session
    const initSession = async () => {
      try {
        void loadMusicStatus();

        const response = await fetch(apiUrl('/api/radio/sessions'), createSessionRequestInit());

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`Failed to create session (${response.status}): ${errorText}`);
        }

        const data = (await response.json()) as CreateSessionResponse;
        const createdSession = extractSessionFromCreateSessionResponse(data);
        const sessionId = extractSessionIdFromCreateSessionResponse(data);

        if (sessionId) {
          setSession(createdSession);
          radioWS.connect(sessionId, {
            onOpen: () => {
              setIsConnected(true);
              setIsConnecting(false);
            },
            onClose: () => setIsConnected(false),
            onError: () => setIsConnected(false),
          });
        } else {
          throw new Error('No session ID received');
        }
      } catch (error) {
        console.error('Failed to initialize session:', error);
        setIsConnecting(false);
        setIsConnected(false);
      }
    };

    initSession();

    // Cleanup on unmount
    return () => {
      cancelled = true;
      setIsConnected(false);
      radioWS.disconnect();
    };
  }, [setSession, updateDJMessage]);

  // Handle user message submission
  const handleSubmit = (text: string) => {
    if (isConnected) {
      radioWS.sendUserRequest(text);
    } else {
      console.warn('WebSocket not connected, cannot send message');
    }
  };

  // Handle quick actions
  const handleQuickAction = (action: string) => {
    const actionMap: Record<string, 'random' | 'skip' | 'quiet' | 'favorite' | 'pause' | 'resume'> = {
      random: 'random',
      skip: 'skip',
      quiet: 'quiet',
      favorites: 'favorite',
      pause: 'pause',
      resume: 'resume',
    };

    const mappedAction = actionMap[action];
    if (mappedAction && isConnected) {
      radioWS.sendQuickAction(mappedAction);
    } else {
      console.warn('Invalid action or WebSocket not connected:', action);
    }
  };

  const isDisabled = isConnecting || !isConnected || Boolean(musicSetupMessage) || session?.status === 'setup_required';

  return (
    <div className={styles.radioPage}>
      <div className={styles.container}>
        <div className={styles.header}>
          <h1 className={styles.logo}>
            Freq<span className={styles.highlight}>Radio</span>
          </h1>
          {isConnecting && (
            <div className={styles.statusBadge}>连接中...</div>
          )}
          {!isConnecting && !isConnected && (
            <div className={styles.statusBadge + ' ' + styles.error}>未连接</div>
          )}
        </div>

        <div className={styles.grid}>
          {/* DJ Card - Top Left */}
          <div className={styles.djSection}>
            <DJCard />
          </div>

          {/* Player Card - Top Right */}
          <div className={styles.playerSection}>
            <PlayerCard onQuickAction={handleQuickAction} />
          </div>

          {/* Input Area - Bottom Full Width */}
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

export default RadioPage;
