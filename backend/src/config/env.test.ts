/**
 * Tests for environment configuration loading
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { loadEnv } from './env';

describe('loadEnv', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    // Clear process.env before each test to ensure clean slate
    process.env = {};
  });

  afterEach(() => {
    // Restore original env
    process.env = originalEnv;
  });

  it('should load valid environment variables successfully', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.PORT = '3000';
    process.env.NODE_ENV = 'development';

    const config = loadEnv();

    expect(config.database.url).toBe('postgresql://user:pass@localhost:5432/db');
    expect(config.jwt.secret).toBe('test-secret-key');
    expect(config.server.port).toBe(3000);
    expect(config.server.nodeEnv).toBe('development');
  });

  it('should use default values for optional JWT expiry variables', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.PORT = '3000';
    process.env.NODE_ENV = 'development';

    const config = loadEnv();

    expect(config.jwt.accessTokenExpiry).toBe('15m');
    expect(config.jwt.refreshTokenExpiry).toBe('7d');
  });

  it('should use custom JWT expiry values when provided', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.PORT = '3000';
    process.env.NODE_ENV = 'development';
    process.env.JWT_ACCESS_TOKEN_EXPIRY = '30m';
    process.env.JWT_REFRESH_TOKEN_EXPIRY = '14d';

    const config = loadEnv();

    expect(config.jwt.accessTokenExpiry).toBe('30m');
    expect(config.jwt.refreshTokenExpiry).toBe('14d');
  });

  it('should load DeepSeek LLM settings without enabling TTS', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.PORT = '3000';
    process.env.NODE_ENV = 'development';
    process.env.DEEPSEEK_API_KEY = 'test-deepseek-key';

    const config = loadEnv();

    expect(config.deepseek).toEqual({
      apiKey: 'test-deepseek-key',
      apiBase: 'https://api.deepseek.com',
      llmModel: 'deepseek-v4-flash',
    });
    expect(config.mimo.apiKey).toBeUndefined();
  });

  it('should load MoreAI TTS settings', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.PORT = '3000';
    process.env.NODE_ENV = 'development';
    process.env.MOREAI_TTS_API_KEY = 'test-moreai-key';
    process.env.MOREAI_TTS_TIMEOUT_MS = '4000';

    const config = loadEnv();

    expect(config.moreaiTts).toEqual({
      apiKey: 'test-moreai-key',
      apiBase: 'https://api.moreai.cloud/v1',
      model: 'speech-2.8-hd',
      voice: 'male-qn-qingse',
      timeoutMs: 4000,
    });
  });

  it('should throw error when DATABASE_URL is missing', () => {
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.PORT = '3000';
    process.env.NODE_ENV = 'development';

    expect(() => loadEnv()).toThrow('Missing required environment variables: DATABASE_URL');
  });

  it('should throw error when JWT_SECRET is missing', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.PORT = '3000';
    process.env.NODE_ENV = 'development';

    expect(() => loadEnv()).toThrow('Missing required environment variables: JWT_SECRET');
  });

  it('should throw error when PORT is missing', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.NODE_ENV = 'development';

    expect(() => loadEnv()).toThrow('Missing required environment variables: PORT');
  });

  it('should throw error when NODE_ENV is missing', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.PORT = '3000';
    delete process.env.NODE_ENV;

    expect(() => loadEnv()).toThrow('Missing required environment variables: NODE_ENV');
  });

  it('should throw error when multiple variables are missing', () => {
    process.env.PORT = '3000';
    delete process.env.DATABASE_URL;
    delete process.env.JWT_SECRET;
    delete process.env.NODE_ENV;

    expect(() => loadEnv()).toThrow('DATABASE_URL');
    expect(() => loadEnv()).toThrow('JWT_SECRET');
    expect(() => loadEnv()).toThrow('NODE_ENV');
  });

  it('should throw error when NODE_ENV is invalid', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.PORT = '3000';
    process.env.NODE_ENV = 'invalid-env';

    expect(() => loadEnv()).toThrow('Invalid NODE_ENV: invalid-env');
  });

  it('should accept production as valid NODE_ENV', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.PORT = '3000';
    process.env.NODE_ENV = 'production';

    const config = loadEnv();
    expect(config.server.nodeEnv).toBe('production');
  });

  it('should reject AUTH_BYPASS=true in production', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.PORT = '3000';
    process.env.NODE_ENV = 'production';
    process.env.AUTH_BYPASS = 'true';

    expect(() => loadEnv()).toThrow('AUTH_BYPASS=true is not allowed in production');
  });

  it('should accept test as valid NODE_ENV', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.PORT = '3000';
    process.env.NODE_ENV = 'test';

    const config = loadEnv();
    expect(config.server.nodeEnv).toBe('test');
  });

  it('should throw error when PORT is not a number', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.PORT = 'not-a-number';
    process.env.NODE_ENV = 'development';

    expect(() => loadEnv()).toThrow('Invalid PORT');
  });

  it('should throw error when PORT is out of valid range (too low)', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.PORT = '0';
    process.env.NODE_ENV = 'development';

    expect(() => loadEnv()).toThrow('Invalid PORT');
  });

  it('should throw error when PORT is out of valid range (too high)', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.PORT = '65536';
    process.env.NODE_ENV = 'development';

    expect(() => loadEnv()).toThrow('Invalid PORT');
  });

  it('should accept valid PORT at boundary values', () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.NODE_ENV = 'development';

    // Test lower boundary
    process.env.PORT = '1';
    let config = loadEnv();
    expect(config.server.port).toBe(1);

    // Reset env
    process.env = { ...originalEnv };
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.NODE_ENV = 'development';

    // Test upper boundary
    process.env.PORT = '65535';
    config = loadEnv();
    expect(config.server.port).toBe(65535);
  });
});
