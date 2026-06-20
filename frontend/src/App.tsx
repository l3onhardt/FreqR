/**
 * App Component
 *
 * Main application component with routing.
 * Handles authentication flow and protected routes.
 */

import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './stores/authStore';
import ErrorBoundary from './components/common/ErrorBoundary';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import SetupPage from './pages/SetupPage';
import RadioPage from './pages/RadioPage';

/**
 * Protected Route Component
 * Redirects to login if user is not authenticated
 */
function ProtectedRoute({ children }: { children: ReactNode }) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const authBypass = import.meta.env.DEV && import.meta.env.VITE_AUTH_BYPASS !== 'false';

  if (!isAuthenticated && !authBypass) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function App() {
  const checkAuth = useAuthStore((state) => state.checkAuth);
  const authBypass = import.meta.env.DEV && import.meta.env.VITE_AUTH_BYPASS !== 'false';

  // Check authentication status on mount
  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          {/* Public Routes */}
          <Route path="/login" element={authBypass ? <Navigate to="/radio" replace /> : <LoginPage />} />
          <Route
            path="/register"
            element={authBypass ? <Navigate to="/radio" replace /> : <RegisterPage />}
          />

          {/* Protected Routes */}
          <Route
            path="/setup"
            element={
              <ProtectedRoute>
                <SetupPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/radio"
            element={
              <ProtectedRoute>
                <RadioPage />
              </ProtectedRoute>
            }
          />

          {/* Default Route - Redirect to Radio */}
          <Route path="/" element={<Navigate to="/radio" replace />} />

          {/* Catch-all - Redirect to Radio */}
          <Route path="*" element={<Navigate to="/radio" replace />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
