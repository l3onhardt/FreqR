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
import { audioPlayer } from '../services/audio';
import styles from './RadioPage.module.css';

function RadioPage() {
  const [isConnecting, setIsConnecting] = useState(true);
  const session = useRadioStore((state) => state.session);
  const currentTrack = useRadioStore((state) => state.currentTrack);

  // Play music when currentTrack changes
  useEffect(() => {
    if (currentTrack && currentTrack.url) {
      audioPlayer.playMusic(currentTrack.url);
    }
  }, [currentTrack]);

  // Initialize WebSocket connection on mount
  useEffect(() => {
    // Create or resume session
    const initSession = async () => {
      try {
        const response = await fetch('/api/radio/sessions', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
        });

        if (!response.ok) {
          throw new Error('Failed to create session');
        }

        const data = await response.json();
        const sessionId = data.session?.id || data.id;

        if (sessionId) {
          radioWS.connect(sessionId);
          setIsConnecting(false);
        } else {
          throw new Error('No session ID received');
        }
      } catch (error) {
        console.error('Failed to initialize session:', error);
        setIsConnecting(false);
      }
    };

    initSession();

    // Cleanup on unmount
    return () => {
      radioWS.disconnect();
    };
  }, []);

  // Handle user message submission
  const handleSubmit = (text: string) => {
    if (radioWS.isConnected) {
      radioWS.sendUserRequest(text);
    } else {
      console.warn('WebSocket not connected, cannot send message');
    }
  };

  // Handle quick actions
  const handleQuickAction = (action: string) => {
    const actionMap: Record<string, 'random' | 'skip' | 'quiet' | 'favorite'> = {
      random: 'random',
      skip: 'skip',
      quiet: 'quiet',
      favorites: 'favorite',
    };

    const mappedAction = actionMap[action];
    if (mappedAction && radioWS.isConnected) {
      radioWS.sendQuickAction(mappedAction);
    } else {
      console.warn('Invalid action or WebSocket not connected:', action);
    }
  };

  const isDisabled = isConnecting || !radioWS.isConnected || session?.status === 'setup_required';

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
          {!isConnecting && !radioWS.isConnected && (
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
            <PlayerCard />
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
