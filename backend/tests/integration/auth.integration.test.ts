/**
 * Authentication Integration Tests
 *
 * End-to-end tests for the complete authentication flow:
 * - User registration
 * - User login
 * - Protected route access (/me)
 * - User logout
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { buildApp } from '../../src/app.js';
import type { FastifyInstance } from 'fastify';
import { integrationDatabaseAvailable } from './database.js';

const hasIntegrationDatabase = await integrationDatabaseAvailable();

describe.skipIf(!hasIntegrationDatabase)('Authentication Integration Tests', () => {
  let app: FastifyInstance;
  let authToken: string;
  let refreshCookie: string;
  const testUser = {
    email: `test-${Date.now()}@example.com`,
    username: `testuser${Date.now()}`,
    password: 'password123456',
  };

  beforeAll(async () => {
    // Build the Fastify application
    app = await buildApp();
  });

  afterAll(async () => {
    // Close the application and database connections
    await app.close();
  });

  beforeEach(() => {
    // Reset auth token and cookies between tests
    authToken = '';
    refreshCookie = '';
  });

  describe('Complete Auth Flow', () => {
    it('should complete full authentication flow: register → login → /me → logout', async () => {
      // Step 1: Register a new user
      const registerResponse = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          email: testUser.email,
          username: testUser.username,
          password: testUser.password,
        },
      });

      expect(registerResponse.statusCode).toBe(201);
      const registerBody = registerResponse.json();
      expect(registerBody).toHaveProperty('user');
      expect(registerBody).toHaveProperty('token');
      expect(registerBody.user).toMatchObject({
        email: testUser.email,
        username: testUser.username,
      });
      expect(registerBody.user).toHaveProperty('id');
      expect(typeof registerBody.token).toBe('string');

      // Verify JWT token structure
      expect(registerBody.token.split('.')).toHaveLength(3);

      // Verify refreshToken cookie is set
      const setCookieHeader = registerResponse.headers['set-cookie'];
      expect(setCookieHeader).toBeDefined();
      expect(setCookieHeader).toContain('refreshToken=');

      // Store token for authenticated requests
      authToken = registerBody.token;
      const userId = registerBody.user.id;

      // Step 2: Access protected route /me with valid token
      const meResponse = await app.inject({
        method: 'GET',
        url: '/api/auth/me',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      expect(meResponse.statusCode).toBe(200);
      const meBody = meResponse.json();
      expect(meBody).toHaveProperty('user');
      expect(meBody.user).toMatchObject({
        id: userId,
        email: testUser.email,
        username: testUser.username,
      });

      // Step 3: Logout
      const logoutResponse = await app.inject({
        method: 'POST',
        url: '/api/auth/logout',
      });

      expect(logoutResponse.statusCode).toBe(200);
      expect(logoutResponse.json()).toEqual({
        message: 'Logged out successfully',
      });

      // Verify refreshToken cookie is cleared
      const clearCookieHeader = logoutResponse.headers['set-cookie'];
      expect(clearCookieHeader).toBeDefined();
      expect(clearCookieHeader).toContain('refreshToken=');
      expect(clearCookieHeader).toContain('Max-Age=0');

      // Step 4: Login with existing credentials
      const loginResponse = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: {
          email: testUser.email,
          password: testUser.password,
        },
      });

      expect(loginResponse.statusCode).toBe(200);
      const loginBody = loginResponse.json();
      expect(loginBody).toHaveProperty('user');
      expect(loginBody).toHaveProperty('token');
      expect(loginBody.user).toMatchObject({
        id: userId,
        email: testUser.email,
        username: testUser.username,
      });

      // Verify new token is issued
      expect(typeof loginBody.token).toBe('string');
      // Note: Tokens may be identical if issued within the same second due to JWT timestamp precision

      // Step 5: Access /me again with new token
      const me2Response = await app.inject({
        method: 'GET',
        url: '/api/auth/me',
        headers: {
          authorization: `Bearer ${loginBody.token}`,
        },
      });

      expect(me2Response.statusCode).toBe(200);
      expect(me2Response.json().user).toMatchObject({
        id: userId,
        email: testUser.email,
        username: testUser.username,
      });
    });

    it('should reject access to /me without authentication token', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/auth/me',
      });

      expect(response.statusCode).toBe(401);
      expect(response.json()).toMatchObject({
        error: 'Unauthorized',
        message: 'Invalid or missing token',
      });
    });

    it('should reject access to /me with invalid token', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/auth/me',
        headers: {
          authorization: 'Bearer invalid.token.here',
        },
      });

      expect(response.statusCode).toBe(401);
      expect(response.json()).toMatchObject({
        error: 'Unauthorized',
      });
    });

    it('should reject duplicate email registration', async () => {
      // First registration
      const firstResponse = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          email: `duplicate-${Date.now()}@example.com`,
          username: `user1-${Date.now()}`,
          password: 'password123',
        },
      });

      expect(firstResponse.statusCode).toBe(201);

      // Attempt duplicate registration with same email
      const duplicateResponse = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          email: firstResponse.json().user.email,
          username: `user2-${Date.now()}`,
          password: 'password123',
        },
      });

      expect(duplicateResponse.statusCode).toBe(409);
      expect(duplicateResponse.json()).toMatchObject({
        error: 'Conflict',
        message: 'Email already registered',
      });
    });

    it('should reject duplicate username registration', async () => {
      // First registration
      const firstResponse = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          email: `user1-${Date.now()}@example.com`,
          username: `duplicate-${Date.now()}`,
          password: 'password123',
        },
      });

      expect(firstResponse.statusCode).toBe(201);

      // Attempt duplicate registration with same username
      const duplicateResponse = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          email: `user2-${Date.now()}@example.com`,
          username: firstResponse.json().user.username,
          password: 'password123',
        },
      });

      expect(duplicateResponse.statusCode).toBe(409);
      expect(duplicateResponse.json()).toMatchObject({
        error: 'Conflict',
        message: 'Username already taken',
      });
    });

    it('should reject login with incorrect password', async () => {
      // Register a user
      const registerResponse = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          email: `testlogin-${Date.now()}@example.com`,
          username: `testlogin${Date.now()}`,
          password: 'correctpassword123',
        },
      });

      expect(registerResponse.statusCode).toBe(201);

      // Attempt login with wrong password
      const loginResponse = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: {
          email: registerResponse.json().user.email,
          password: 'wrongpassword',
        },
      });

      expect(loginResponse.statusCode).toBe(401);
      expect(loginResponse.json()).toMatchObject({
        error: 'Unauthorized',
        message: 'Invalid email or password',
      });
    });

    it('should reject login with non-existent email', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: {
          email: 'nonexistent@example.com',
          password: 'password123',
        },
      });

      expect(response.statusCode).toBe(401);
      expect(response.json()).toMatchObject({
        error: 'Unauthorized',
        message: 'Invalid email or password',
      });
    });

    it('should validate registration input', async () => {
      // Invalid email
      const invalidEmailResponse = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          email: 'not-an-email',
          username: 'validuser',
          password: 'password123',
        },
      });

      expect(invalidEmailResponse.statusCode).toBe(400);

      // Password too short
      const shortPasswordResponse = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          email: 'valid@example.com',
          username: 'validuser',
          password: 'short',
        },
      });

      expect(shortPasswordResponse.statusCode).toBe(400);

      // Username too short
      const shortUsernameResponse = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          email: 'valid@example.com',
          username: 'ab',
          password: 'password123',
        },
      });

      expect(shortUsernameResponse.statusCode).toBe(400);
    });
  });

  describe('Health Check', () => {
    it('should return health status', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/health',
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body).toHaveProperty('status', 'ok');
      expect(body).toHaveProperty('timestamp');
      expect(body).toHaveProperty('environment');
    });
  });
});
