import { useRadioStore } from '../../stores/radioStore';
import styles from './PlayerCard.module.css';

interface PlayerCardProps {
  onQuickAction?: (action: 'pause' | 'resume') => void;
}

export default function PlayerCard({ onQuickAction }: PlayerCardProps) {
  const { currentTrack, isPlaying, progress, setupRequired, lastError, connectionState } = useRadioStore();

  const handlePlayPause = () => {
    if (isPlaying) {
      onQuickAction?.('pause');
    } else {
      onQuickAction?.('resume');
    }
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
        <button className={styles.controlBtn} title="Previous" disabled>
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
        <button className={styles.controlBtn} title="Next" disabled>
          &gt;&gt;
        </button>
        <button className={styles.controlBtn} title="Volume" disabled>
          Vol
        </button>
      </div>
    </div>
  );
}
