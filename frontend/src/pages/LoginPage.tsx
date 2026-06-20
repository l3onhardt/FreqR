/**
 * Login Page
 *
 * Simple page wrapper for the LoginForm component.
 * Handles the login route and redirects to main app after successful login.
 */

import LoginForm from '../components/auth/LoginForm';
import styles from './LoginPage.module.css';

function LoginPage() {
  return (
    <div className={styles.loginPage}>
      <div className={styles.container}>
        <LoginForm />
      </div>
    </div>
  );
}

export default LoginPage;
