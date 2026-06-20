import { useRadioStore } from '../../stores/radioStore';
import { audioPlayer } from '../../services/audio';
import styles from './PlayerCard.module.css';

export default function PlayerCard() {
  const { currentTrack, isPlaying, progress } = useRadioStore();

  const handlePlayPause = () => {
    if (isPlaying) {
      audioPlayer.pause();
    } else {
      audioPlayer.resume();
    }
  };

  if (!currentTrack) {
    return (
      <div className={styles.playerCard}>
        <div className={styles.placeholder}>
          <div className={styles.placeholderIcon}>🎵</div>
          <p className={styles.placeholderText}>等待 DJ 开始播放...</p>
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
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className={styles.controls}>
        <button className={styles.controlBtn} title="上一首" disabled>
          ⏮
        </button>
        <button
          className={`${styles.controlBtn} ${styles.playBtn}`}
          onClick={handlePlayPause}
          title={isPlaying ? '暂停' : '播放'}
        >
          {isPlaying ? '⏸' : '▶️'}
        </button>
        <button className={styles.controlBtn} title="下一首" disabled>
          ⏭
        </button>
        <button className={styles.controlBtn} title="音量" disabled>
          🔊
        </button>
      </div>
    </div>
  );
}
