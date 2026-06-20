/**
 * Register Page
 *
 * Simple page wrapper for the RegisterForm component.
 * Handles the registration route and redirects to main app after successful registration.
 */

import RegisterForm from '../components/auth/RegisterForm';
import styles from './RegisterPage.module.css';

function RegisterPage() {
  return (
    <div className={styles.registerPage}>
      <div className={styles.container}>
        <RegisterForm />
      </div>
    </div>
  );
}

export default RegisterPage;
