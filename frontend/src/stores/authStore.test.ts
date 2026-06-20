/**
 * Authentication Store Tests
 *
 * Tests for Zustand authentication state management.
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { useAuthStore } from './authStore';
import type { User } from '../services/types';

// Mock fetch globally
globalThis.fetch = vi.fn();

describe('authStore', () => {
  const originalEnv = { ...import.meta.env };

  beforeEach(() => {
    // Clear localStorage
    localStorage.clear();

    // Reset store state before each test
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      isLoading: false,
    });

    // Clear all mocks
    vi.clearAllMocks();
    Object.assign(import.meta.env, originalEnv, {
      DEV: false,
      VITE_AUTH_BYPASS: undefined,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    Object.assign(import.meta.env, originalEnv);
  });

  describe('Initial State', () => {
    it('should have correct initial state', () => {
      const state = useAuthStore.getState();

      expect(state.user).toBeNull();
      expect(state.isAuthenticated).toBe(false);
      expect(state.isLoading).toBe(false);
    });
  });

  describe('login', () => {
    it('should login successfully with valid credentials', async () => {
      const mockUser: User = {
        id: 'user-1',
        username: 'testuser',
        email: 'test@example.com',
      };

      const mockResponse = {
        user: mockUser,
        token: 'mock-jwt-token',
      };

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      } as Response);

      await useAuthStore.getState().login('test@example.com', 'password123');

      const state = useAuthStore.getState();
      expect(state.user).toEqual(mockUser);
      expect(state.isAuthenticated).toBe(true);
      expect(state.isLoading).toBe(false);

      expect(fetch).toHaveBeenCalledWith('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: 'test@example.com',
          password: 'password123',
        }),
      });
    });

    it('should set isLoading to true during login', async () => {
      const mockUser: User = {
        id: 'user-1',
        username: 'testuser',
        email: 'test@example.com',
      };

      let resolveLogin: (value: Response) => void;
      const loginPromise = new Promise<Response>((resolve) => {
        resolveLogin = resolve;
      });

      vi.mocked(fetch).mockReturnValueOnce(loginPromise);

      // Start login (don't await yet)
      const loginCall = useAuthStore.getState().login('test@example.com', 'password123');

      // Check loading state is true immediately
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(useAuthStore.getState().isLoading).toBe(true);

      // Resolve the login
      resolveLogin!(
        new Response(JSON.stringify({ user: mockUser, token: 'token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      await loginCall;

      expect(useAuthStore.getState().isLoading).toBe(false);
    });

    it('should throw error on login failure', async () => {
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({
          error: 'Unauthorized',
          message: 'Invalid email or password',
        }),
      } as Response);

      await expect(
        useAuthStore.getState().login('test@example.com', 'wrongpassword')
      ).rejects.toThrow('Invalid email or password');

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.isAuthenticated).toBe(false);
      expect(state.isLoading).toBe(false);
    });

    it('should handle network errors', async () => {
      vi.mocked(fetch).mockRejectedValueOnce(new Error('Network error'));

      await expect(
        useAuthStore.getState().login('test@example.com', 'password123')
      ).rejects.toThrow('Network error');

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.isAuthenticated).toBe(false);
      expect(state.isLoading).toBe(false);
    });
  });

  describe('register', () => {
    it('should register successfully with valid data', async () => {
      const mockUser: User = {
        id: 'user-1',
        username: 'newuser',
        email: 'new@example.com',
      };

      const mockResponse = {
        user: mockUser,
        token: 'mock-jwt-token',
      };

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => mockResponse,
      } as Response);

      await useAuthStore.getState().register('new@example.com', 'newuser', 'password123');

      const state = useAuthStore.getState();
      expect(state.user).toEqual(mockUser);
      expect(state.isAuthenticated).toBe(true);
      expect(state.isLoading).toBe(false);

      expect(fetch).toHaveBeenCalledWith('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: 'new@example.com',
          username: 'newuser',
          password: 'password123',
        }),
      });
    });

    it('should throw error if email already registered', async () => {
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: false,
        status: 409,
        json: async () => ({
          error: 'Conflict',
          message: 'Email already registered',
        }),
      } as Response);

      await expect(
        useAuthStore.getState().register('existing@example.com', 'newuser', 'password123')
      ).rejects.toThrow('Email already registered');

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.isAuthenticated).toBe(false);
    });

    it('should throw error if username already taken', async () => {
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: false,
        status: 409,
        json: async () => ({
          error: 'Conflict',
          message: 'Username already taken',
        }),
      } as Response);

      await expect(
        useAuthStore.getState().register('new@example.com', 'existinguser', 'password123')
      ).rejects.toThrow('Username already taken');

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.isAuthenticated).toBe(false);
    });
  });

  describe('logout', () => {
    it('should logout successfully', async () => {
      // Set up authenticated state
      const mockUser: User = {
        id: 'user-1',
        username: 'testuser',
        email: 'test@example.com',
      };

      useAuthStore.setState({
        user: mockUser,
        isAuthenticated: true,
        isLoading: false,
      });

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ message: 'Logged out successfully' }),
      } as Response);

      await useAuthStore.getState().logout();

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.isAuthenticated).toBe(false);
      expect(state.isLoading).toBe(false);

      expect(fetch).toHaveBeenCalledWith('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
    });

    it('should clear state even if logout request fails', async () => {
      const mockUser: User = {
        id: 'user-1',
        username: 'testuser',
        email: 'test@example.com',
      };

      useAuthStore.setState({
        user: mockUser,
        isAuthenticated: true,
        isLoading: false,
      });

      vi.mocked(fetch).mockRejectedValueOnce(new Error('Network error'));
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

      await useAuthStore.getState().logout();

      // State should still be cleared
      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.isAuthenticated).toBe(false);
      expect(consoleError).toHaveBeenCalledWith('Logout request failed:', expect.any(Error));
    });
  });

  describe('checkAuth', () => {
    it('uses a local test user when auth bypass is enabled', async () => {
      Object.assign(import.meta.env, {
        DEV: true,
        VITE_AUTH_BYPASS: 'true',
      });

      await useAuthStore.getState().checkAuth();

      const state = useAuthStore.getState();
      expect(state.user).toEqual({
        id: 'local-test-user',
        username: 'local tester',
        email: 'local@test.freqradio',
      });
      expect(state.isAuthenticated).toBe(true);
      expect(state.isLoading).toBe(false);
      expect(fetch).not.toHaveBeenCalled();
    });

    it('should restore authenticated user from session', async () => {
      const mockUser: User = {
        id: 'user-1',
        username: 'testuser',
        email: 'test@example.com',
      };

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ user: mockUser }),
      } as Response);

      await useAuthStore.getState().checkAuth();

      const state = useAuthStore.getState();
      expect(state.user).toEqual(mockUser);
      expect(state.isAuthenticated).toBe(true);
      expect(state.isLoading).toBe(false);

      expect(fetch).toHaveBeenCalledWith('/api/auth/me', {
        credentials: 'include',
      });
    });

    it('should handle unauthenticated state', async () => {
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ error: 'Unauthorized' }),
      } as Response);

      await useAuthStore.getState().checkAuth();

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.isAuthenticated).toBe(false);
      expect(state.isLoading).toBe(false);
    });

    it('should handle network errors gracefully', async () => {
      vi.mocked(fetch).mockRejectedValueOnce(new Error('Network error'));
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

      await useAuthStore.getState().checkAuth();

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.isAuthenticated).toBe(false);
      expect(state.isLoading).toBe(false);
      expect(consoleError).toHaveBeenCalledWith('Auth check failed:', expect.any(Error));
    });
  });

  describe('State Persistence', () => {
    it('should persist auth state to localStorage', async () => {
      const mockUser: User = {
        id: 'user-1',
        username: 'testuser',
        email: 'test@example.com',
      };

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ user: mockUser, token: 'token' }),
      } as Response);

      await useAuthStore.getState().login('test@example.com', 'password123');

      // Check that localStorage was updated
      const stored = localStorage.getItem('auth-storage');
      expect(stored).toBeTruthy();

      const parsed = JSON.parse(stored!);
      expect(parsed.state.user).toEqual(mockUser);
      expect(parsed.state.isAuthenticated).toBe(true);
    });

    it('should restore state from localStorage on init', async () => {
      const mockUser: User = {
        id: 'user-1',
        username: 'testuser',
        email: 'test@example.com',
      };

      // Simulate persisted state
      localStorage.setItem(
        'auth-storage',
        JSON.stringify({
          state: {
            user: mockUser,
            isAuthenticated: true,
          },
          version: 0,
        })
      );

      // Trigger rehydration by accessing the store's persist rehydrate method
      // In Zustand persist v4, we need to manually rehydrate in tests
      await useAuthStore.persist.rehydrate();

      const state = useAuthStore.getState();
      expect(state.user).toEqual(mockUser);
      expect(state.isAuthenticated).toBe(true);
    });
  });
});
