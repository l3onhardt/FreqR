/**
 * Authentication Service Tests
 *
 * Tests for user registration, login, and password hashing.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { UserPublic, UserWithToken } from '../src/types/index';

// Mock Prisma Client
const mockPrisma = {
  user: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
};

// Mock bcrypt
vi.mock('bcrypt', () => ({
  default: {
    hash: vi.fn(),
    compare: vi.fn(),
  },
}));

// Mock environment config
vi.mock('../src/config/env', () => ({
  loadEnv: vi.fn(() => ({
    database: { url: 'postgresql://test' },
    jwt: {
      secret: 'test-secret',
      accessTokenExpiry: '15m',
      refreshTokenExpiry: '7d',
    },
    server: {
      port: 3000,
      nodeEnv: 'test' as const,
    },
  })),
}));

import { registerUser, loginUser } from '../src/services/auth.service';
import bcrypt from 'bcrypt';

describe('Authentication Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('registerUser', () => {
    it('should register a new user with hashed password', async () => {
      const mockUser = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        email: 'test@example.com',
        username: 'testuser',
        passwordHash: '$2b$10$hashedpassword',
        avatarUrl: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue(mockUser);
      vi.mocked(bcrypt.hash).mockResolvedValue('$2b$10$hashedpassword' as never);

      const result: UserPublic = await registerUser(
        mockPrisma as any,
        'test@example.com',
        'testuser',
        'password123'
      );

      expect(result).toEqual({
        id: mockUser.id,
        email: mockUser.email,
        username: mockUser.username,
        avatarUrl: mockUser.avatarUrl,
      });

      expect(bcrypt.hash).toHaveBeenCalledWith('password123', 10);

      expect(mockPrisma.user.create).toHaveBeenCalledWith({
        data: {
          email: 'test@example.com',
          username: 'testuser',
          passwordHash: '$2b$10$hashedpassword',
        },
      });
    });

    it('should throw error if email already exists', async () => {
      const existingUser = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        email: 'test@example.com',
        username: 'existinguser',
        passwordHash: '$2b$10$hashedpassword',
        avatarUrl: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.user.findUnique.mockResolvedValue(existingUser);

      await expect(
        registerUser(mockPrisma as any, 'test@example.com', 'newuser', 'password123')
      ).rejects.toThrow('Email already registered');

      expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });

    it('should throw error if username already exists', async () => {
      const existingUser = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        email: 'other@example.com',
        username: 'testuser',
        passwordHash: '$2b$10$hashedpassword',
        avatarUrl: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.user.findUnique
        .mockResolvedValueOnce(null) // email check passes
        .mockResolvedValueOnce(existingUser); // username check fails

      await expect(
        registerUser(mockPrisma as any, 'new@example.com', 'testuser', 'password123')
      ).rejects.toThrow('Username already taken');

      expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });

    it('should validate email format', async () => {
      await expect(
        registerUser(mockPrisma as any, 'invalid-email', 'testuser', 'password123')
      ).rejects.toThrow('Invalid email format');

      expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
      expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });

    it('should validate password length (minimum 8 characters)', async () => {
      await expect(
        registerUser(mockPrisma as any, 'test@example.com', 'testuser', 'short')
      ).rejects.toThrow('Password must be at least 8 characters');

      expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
      expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });

    it('should validate username length (3-30 characters)', async () => {
      await expect(
        registerUser(mockPrisma as any, 'test@example.com', 'ab', 'password123')
      ).rejects.toThrow('Username must be between 3 and 30 characters');

      await expect(
        registerUser(mockPrisma as any, 'test@example.com', 'a'.repeat(31), 'password123')
      ).rejects.toThrow('Username must be between 3 and 30 characters');

      expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
      expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });
  });

  describe('loginUser', () => {
    it('should login user with valid credentials and return JWT token', async () => {
      const mockUser = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        email: 'test@example.com',
        username: 'testuser',
        passwordHash: '$2b$10$hashedpassword',
        avatarUrl: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      vi.mocked(bcrypt.compare).mockResolvedValue(true as never);

      const result: UserWithToken = await loginUser(
        mockPrisma as any,
        'test@example.com',
        'password123'
      );

      expect(result).toMatchObject({
        id: mockUser.id,
        email: mockUser.email,
        username: mockUser.username,
        avatarUrl: mockUser.avatarUrl,
      });

      expect(result.token).toBeDefined();
      expect(typeof result.token).toBe('string');
      expect(result.token.length).toBeGreaterThan(0);

      // Verify JWT token structure (header.payload.signature)
      expect(result.token.split('.')).toHaveLength(3);

      expect(bcrypt.compare).toHaveBeenCalledWith('password123', '$2b$10$hashedpassword');
    });

    it('should throw error if user not found', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(
        loginUser(mockPrisma as any, 'nonexistent@example.com', 'password123')
      ).rejects.toThrow('Invalid credentials');
    });

    it('should throw error if password is incorrect', async () => {
      const mockUser = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        email: 'test@example.com',
        username: 'testuser',
        passwordHash: '$2b$10$hashedpassword',
        avatarUrl: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      vi.mocked(bcrypt.compare).mockResolvedValue(false as never);

      await expect(
        loginUser(mockPrisma as any, 'test@example.com', 'wrongpassword')
      ).rejects.toThrow('Invalid credentials');
    });

    it('should validate email format', async () => {
      await expect(
        loginUser(mockPrisma as any, 'invalid-email', 'password123')
      ).rejects.toThrow('Invalid email format');

      expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
    });
  });
});
