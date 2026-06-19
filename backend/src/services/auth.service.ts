/**
 * Authentication Service
 *
 * Handles user registration, login, and password hashing using bcrypt.
 * Generates JWT tokens for authenticated users.
 */

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import type { SignOptions } from 'jsonwebtoken';
import type { UserPublic, UserWithToken } from '../types/index';
import { loadEnv } from '../config/env';

// Constants
const BCRYPT_SALT_ROUNDS = 10;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validates email format
 */
function validateEmail(email: string): void {
  if (!EMAIL_REGEX.test(email)) {
    throw new Error('Invalid email format');
  }
}

/**
 * Validates password requirements
 */
function validatePassword(password: string): void {
  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters');
  }
}

/**
 * Validates username requirements
 */
function validateUsername(username: string): void {
  if (username.length < 3 || username.length > 30) {
    throw new Error('Username must be between 3 and 30 characters');
  }
}

/**
 * Converts database user to public user (excludes password hash)
 */
function toUserPublic(user: {
  id: string;
  email: string;
  username: string;
  avatarUrl: string | null;
}): UserPublic {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    avatarUrl: user.avatarUrl,
  };
}

/**
 * Generates JWT token for user
 */
function generateToken(userId: string, email: string): string {
  const config = loadEnv();
  const signOptions: SignOptions = {
    expiresIn: config.jwt.accessTokenExpiry as SignOptions['expiresIn'],
  };

  return jwt.sign(
    {
      sub: userId,
      email: email,
    },
    config.jwt.secret,
    signOptions
  );
}

/**
 * Registers a new user with hashed password
 *
 * @param prisma - Prisma client instance
 * @param email - User's email address
 * @param username - User's username
 * @param password - User's plain text password (will be hashed)
 * @returns Public user data (without password hash)
 * @throws {Error} If validation fails or user already exists
 */
export async function registerUser(
  prisma: PrismaClient,
  email: string,
  username: string,
  password: string
): Promise<UserPublic> {
  // Validate input
  validateEmail(email);
  validateUsername(username);
  validatePassword(password);

  // Check if email already exists
  const existingEmail = await prisma.user.findUnique({
    where: { email },
  });

  if (existingEmail) {
    throw new Error('Email already registered');
  }

  // Check if username already exists
  const existingUsername = await prisma.user.findUnique({
    where: { username },
  });

  if (existingUsername) {
    throw new Error('Username already taken');
  }

  // Hash password
  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  // Create user
  const user = await prisma.user.create({
    data: {
      email,
      username,
      passwordHash,
    },
  });

  return toUserPublic(user);
}

/**
 * Authenticates user and returns user data with JWT token
 *
 * @param prisma - Prisma client instance
 * @param email - User's email address
 * @param password - User's plain text password
 * @returns User data with JWT token
 * @throws {Error} If credentials are invalid
 */
export async function loginUser(
  prisma: PrismaClient,
  email: string,
  password: string
): Promise<UserWithToken> {
  // Validate input
  validateEmail(email);

  // Find user by email
  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    throw new Error('Invalid credentials');
  }

  // Verify password
  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

  if (!isPasswordValid) {
    throw new Error('Invalid credentials');
  }

  // Generate JWT token
  const token = generateToken(user.id, user.email);

  // Return user data with token
  return {
    ...toUserPublic(user),
    token,
  };
}
