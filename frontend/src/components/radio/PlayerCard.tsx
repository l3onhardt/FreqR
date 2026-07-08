import { useRadioStore } from '../../stores/radioStore';
import type { RadioQuickAction } from '../../services/types';
import styles from './PlayerCard.module.css';

interface PlayerCardProps {
  onQuickAction?: (action: RadioQuickAction) => void;
}

export default function PlayerCard({ onQuickAction }: PlayerCardProps) {
  const {
    currentTrack,
    isPlaying,
    progress,
    setupRequired,
    lastError,
    connectionState,
    setPlaying,
    setProgress,
  } = useRadioStore();

  const handlePlayPause = () => {
    if (isPlaying) {
      setPlaying(false);
      onQuickAction?.('pause');
    } else {
      setPlaying(true);
      onQuickAction?.('resume');
    }
  };

  const handleQuickAction = (action: RadioQuickAction) => {
    if (action === 'skip' || action === 'previous') {
      setPlaying(true);
      setProgress(0);
    }

    onQuickAction?.(action);
  };

  if (!currentTrack) {
    const placeholderText =
      setupRequired?.message ??
      lastError?.message ??
      (connectionState === 'connected'
        ? 'Waiting for the DJ to start host playback...'
        : `Radio connection: ${connectionState}`);

    return (
      <div className={styles.playerCard}>
        <div className={styles.placeholder}>
          <div className={styles.placeholderIcon}>♪</div>
          <p className={styles.placeholderText}>{placeholderText}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.playerCard}>
      <div className={styles.albumCover}>
        <img
          src={currentTrack.coverUrl || '/placeholder-album.png'}
          alt={currentTrack.title}
          className={styles.coverImage}
        />
      </div>

      <div className={styles.trackInfo}>
        <h2 className={styles.title}>{currentTrack.title}</h2>
        <p className={styles.artist}>{currentTrack.artist}</p>
        {currentTrack.album && (
          <p className={styles.album}>{currentTrack.album}</p>
        )}
      </div>

      <div className={styles.progressBar}>
        <div
          className={styles.progressFill}
          style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }}
        />
      </div>

      <div className={styles.controls}>
        <button
          className={styles.controlBtn}
          onClick={() => handleQuickAction('previous')}
          disabled={!onQuickAction}
          title="Previous"
          aria-label="Previous"
        >
          &lt;&lt;
        </button>
        <button
          className={`${styles.controlBtn} ${styles.playBtn}`}
          onClick={handlePlayPause}
          disabled={!onQuickAction}
          title={isPlaying ? 'Pause' : 'Resume'}
        >
          {isPlaying ? 'II' : '>'}
        </button>
        <button
          className={styles.controlBtn}
          onClick={() => handleQuickAction('skip')}
          disabled={!onQuickAction}
          title="Next"
          aria-label="Next"
        >
          &gt;&gt;
        </button>
        <button
          className={styles.controlBtn}
          onClick={() => handleQuickAction('volume_down')}
          disabled={!onQuickAction}
          title="Volume down"
          aria-label="Volume down"
        >
          -
        </button>
        <button
          className={styles.controlBtn}
          onClick={() => handleQuickAction('volume_up')}
          disabled={!onQuickAction}
          title="Volume up"
          aria-label="Volume up"
        >
          +
        </button>
      </div>
    </div>
  );
}
