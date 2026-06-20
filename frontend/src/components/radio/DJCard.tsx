import { useEffect, useState } from 'react';
import Scene from '../three/Scene';
import { useRadioStore } from '../../stores/radioStore';
import styles from './DJCard.module.css';

export default function DJCard() {
  const { djMessage, djAudioUrl } = useRadioStore();
  const [speaking, setSpeaking] = useState(false);
  const [displayedMessage, setDisplayedMessage] = useState('');

  // Typewriter effect for DJ message
  useEffect(() => {
    if (!djMessage) {
      setDisplayedMessage('');
      return;
    }

    let currentIndex = 0;
    setDisplayedMessage('');

    const interval = setInterval(() => {
      if (currentIndex < djMessage.length) {
        setDisplayedMessage(djMessage.slice(0, currentIndex + 1));
        currentIndex++;
      } else {
        clearInterval(interval);
      }
    }, 30);

    return () => clearInterval(interval);
  }, [djMessage]);

  useEffect(() => {
    if (djAudioUrl) {
      const tts = new Audio(djAudioUrl);
      setSpeaking(true);

      const stopSpeaking = () => setSpeaking(false);
      tts.addEventListener('ended', stopSpeaking);
      tts.addEventListener('error', stopSpeaking);
      tts.play().catch(stopSpeaking);

      return () => {
        tts.pause();
        tts.removeEventListener('ended', stopSpeaking);
        tts.removeEventListener('error', stopSpeaking);
      };
    }

    setSpeaking(false);
  }, [djAudioUrl]);

  return (
    <div className={styles.djCard}>
      <div className={styles.avatarContainer}>
        <Scene speaking={speaking} />
      </div>

      <div className={styles.messageContainer}>
        {displayedMessage ? (
          <p className={styles.message}>{displayedMessage}</p>
        ) : (
          <p className={styles.placeholder}>AI DJ 正在准备...</p>
        )}
      </div>

      {speaking && (
        <div className={styles.speakingIndicator}>
          <span className={styles.dot}></span>
          <span className={styles.dot}></span>
          <span className={styles.dot}></span>
        </div>
      )}
    </div>
  );
}
