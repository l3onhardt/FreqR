/**
 * Setup Page
 *
 * Displays ncm-cli setup instructions and status.
 * Checks if NetEase Cloud Music CLI is properly configured.
 */

import { useState, useEffect } from 'react';
import { getNcmCliSetupSteps } from '../services/radioContract';
import styles from './SetupPage.module.css';

interface SetupStatus {
  isConfigured: boolean;
  message: string;
}

function SetupPage() {
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const setupSteps = getNcmCliSetupSteps();

  useEffect(() => {
    checkSetupStatus();
  }, []);

  const checkSetupStatus = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/music/status', {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to check setup status');
      }

      const data = await response.json();
      const ncmStatus = data.status;
      setStatus({
        isConfigured: ncmStatus?.installed && ncmStatus?.configured && ncmStatus?.loggedIn || false,
        message: ncmStatus?.message || 'Status unknown',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={styles.setupPage}>
      <div className={styles.container}>
        <h1 className={styles.title}>
          Setup Host <span className={styles.highlight}>NetEase Cloud Music</span>
        </h1>

        {isLoading && (
          <div className={styles.statusCard}>
            <p>Checking setup status...</p>
          </div>
        )}

        {error && (
          <div className={styles.errorCard}>
            <p className={styles.errorText}>{error}</p>
            <button onClick={checkSetupStatus} className={styles.retryButton}>
              Retry
            </button>
          </div>
        )}

        {status && !isLoading && (
          <>
            <div
              className={`${styles.statusCard} ${
                status.isConfigured ? styles.success : styles.warning
              }`}
            >
              <div className={styles.statusIcon}>
                {status.isConfigured ? '✓' : '⚠'}
              </div>
              <p className={styles.statusText}>{status.message}</p>
            </div>

            {!status.isConfigured && (
              <div className={styles.instructions}>
                <h2 className={styles.subtitle}>Setup Instructions</h2>
                <ol className={styles.stepList}>
                  {setupSteps.map((step) => (
                    <li key={step.label}>
                      {step.label}
                      {step.command && <code className={styles.code}>{step.command}</code>}
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {status.isConfigured && (
              <div className={styles.successMessage}>
                <p>Host NetEase Cloud Music is ready. Music plays on this machine.</p>
                <a href="/radio" className={styles.continueLink}>
                  Go to Radio →
                </a>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default SetupPage;
