/**
 * Authentication Store
 *
 * Zustand store for managing user authentication state.
 * Handles login, register, logout, and session restoration.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User, ApiResponse } from '../services/types';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
}

interface LoginResponse {
  user: User;
  token: string;
}

interface RegisterResponse {
  user: User;
  token: string;
}

interface MeResponse {
  user: User;
}

const localTestUser: User = {
  id: 'local-test-user',
  username: 'local tester',
  email: 'local@test.freqradio',
};

function isAuthBypassEnabled() {
  return import.meta.env.DEV && import.meta.env.VITE_AUTH_BYPASS !== 'false';
}

/**
 * Authentication store with persistence
 */
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isAuthenticated: false,
      isLoading: false,

      /**
       * Login with email and password
       */
      login: async (email: string, password: string) => {
        set({ isLoading: true });

        try {
          const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            credentials: 'include',
            body: JSON.stringify({ email, password }),
          });

          if (!response.ok) {
            const error: ApiResponse<never> = await response.json();
            throw new Error(error.message || error.error || 'Login failed');
          }

          const data: LoginResponse = await response.json();

          set({
            user: data.user,
            isAuthenticated: true,
            isLoading: false,
          });
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },

      /**
       * Register new user
       */
      register: async (email: string, username: string, password: string) => {
        set({ isLoading: true });

        try {
          const response = await fetch('/api/auth/register', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            credentials: 'include',
            body: JSON.stringify({ email, username, password }),
          });

          if (!response.ok) {
            const error: ApiResponse<never> = await response.json();
            throw new Error(error.message || error.error || 'Registration failed');
          }

          const data: RegisterResponse = await response.json();

          set({
            user: data.user,
            isAuthenticated: true,
            isLoading: false,
          });
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },

      /**
       * Logout current user
       */
      logout: async () => {
        set({ isLoading: true });

        try {
          await fetch('/api/auth/logout', {
            method: 'POST',
            credentials: 'include',
          });
        } catch (error) {
          // Continue with logout even if request fails
          console.error('Logout request failed:', error);
        } finally {
          // Always clear local state
          set({
            user: null,
            isAuthenticated: false,
            isLoading: false,
          });
        }
      },

      /**
       * Check if user is authenticated (restore session)
       */
      checkAuth: async () => {
        if (isAuthBypassEnabled()) {
          set({
            user: localTestUser,
            isAuthenticated: true,
            isLoading: false,
          });
          return;
        }

        set({ isLoading: true });

        try {
          const response = await fetch('/api/auth/me', {
            credentials: 'include',
          });

          if (!response.ok) {
            // Not authenticated or session expired
            set({
              user: null,
              isAuthenticated: false,
              isLoading: false,
            });
            return;
          }

          const data: MeResponse = await response.json();

          set({
            user: data.user,
            isAuthenticated: true,
            isLoading: false,
          });
        } catch (error) {
          // Handle network errors gracefully
          console.error('Auth check failed:', error);
          set({
            user: null,
            isAuthenticated: false,
            isLoading: false,
          });
        }
      },
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);
