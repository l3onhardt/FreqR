import { useState, FormEvent, KeyboardEvent } from 'react';
import styles from './InputArea.module.css';

interface InputAreaProps {
  onSubmit: (text: string) => void;
  onQuickAction: (action: string) => void;
  disabled?: boolean;
}

export default function InputArea({
  onSubmit,
  onQuickAction,
  disabled = false,
}: InputAreaProps) {
  const [inputText, setInputText] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (inputText.trim() && !disabled) {
      onSubmit(inputText.trim());
      setInputText('');
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const handleQuickAction = (action: string) => {
    if (!disabled) {
      onQuickAction(action);
    }
  };

  return (
    <div className={styles.inputArea}>
      <form onSubmit={handleSubmit} className={styles.form}>
        <div className={styles.inputWrapper}>
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="告诉 DJ 你想听什么..."
            className={styles.input}
            disabled={disabled}
          />
          <button
            type="submit"
            className={styles.submitBtn}
            disabled={disabled || !inputText.trim()}
            title="发送"
          >
            ▶️
          </button>
        </div>
      </form>

      <div className={styles.quickActions}>
        <button
          className={styles.quickBtn}
          onClick={() => handleQuickAction('random')}
          disabled={disabled}
          title="随机播放一首歌"
        >
          <span className={styles.btnIcon}>✨</span>
          <span className={styles.btnText}>随便放</span>
        </button>

        <button
          className={styles.quickBtn}
          onClick={() => handleQuickAction('skip')}
          disabled={disabled}
          title="跳过当前歌曲"
        >
          <span className={styles.btnIcon}>⚡</span>
          <span className={styles.btnText}>换一首</span>
        </button>

        <button
          className={styles.quickBtn}
          onClick={() => handleQuickAction('quiet')}
          disabled={disabled}
          title="播放安静的音乐"
        >
          <span className={styles.btnIcon}>🌙</span>
          <span className={styles.btnText}>安静点</span>
        </button>

        <button
          className={styles.quickBtn}
          onClick={() => handleQuickAction('favorites')}
          disabled={disabled}
          title="播放我的最爱"
        >
          <span className={styles.btnIcon}>❤️</span>
          <span className={styles.btnText}>我的最爱</span>
        </button>
      </div>
    </div>
  );
}
