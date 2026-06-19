/**
 * Environment Configuration Module
 *
 * Validates and loads environment variables required for the application.
 * Throws an error if required variables are missing.
 */

export interface EnvConfig {
  database: {
    url: string;
  };
  redis: {
    url: string;
  };
  jwt: {
    secret: string;
    accessTokenExpiry: string;
    refreshTokenExpiry: string;
  };
  server: {
    port: number;
    nodeEnv: 'development' | 'production' | 'test';
  };
}

/**
 * Loads and validates environment variables
 * @throws {Error} If required environment variables are missing
 * @returns {EnvConfig} Validated environment configuration
 */
export function loadEnv(): EnvConfig {
  const missingVars: string[] = [];

  // Required environment variables
  const DATABASE_URL = process.env.DATABASE_URL;
  const JWT_SECRET = process.env.JWT_SECRET;
  const PORT = process.env.PORT;
  const NODE_ENV = process.env.NODE_ENV;

  // Check for missing required variables
  if (!DATABASE_URL) missingVars.push('DATABASE_URL');
  if (!JWT_SECRET) missingVars.push('JWT_SECRET');
  if (!PORT) missingVars.push('PORT');
  if (!NODE_ENV) missingVars.push('NODE_ENV');

  if (missingVars.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missingVars.join(', ')}\n` +
        `Please check your .env file against .env.example`
    );
  }

  // Validate NODE_ENV
  const validNodeEnvs = ['development', 'production', 'test'];
  if (!validNodeEnvs.includes(NODE_ENV!)) {
    throw new Error(`Invalid NODE_ENV: ${NODE_ENV}. Must be one of: ${validNodeEnvs.join(', ')}`);
  }

  // Validate PORT
  const port = parseInt(PORT!, 10);
  if (isNaN(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: ${PORT}. Must be a number between 1 and 65535`);
  }

  // Optional variables with defaults
  const JWT_ACCESS_TOKEN_EXPIRY = process.env.JWT_ACCESS_TOKEN_EXPIRY || '15m';
  const JWT_REFRESH_TOKEN_EXPIRY = process.env.JWT_REFRESH_TOKEN_EXPIRY || '7d';
  const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

  return {
    database: {
      url: DATABASE_URL!,
    },
    redis: {
      url: REDIS_URL,
    },
    jwt: {
      secret: JWT_SECRET!,
      accessTokenExpiry: JWT_ACCESS_TOKEN_EXPIRY,
      refreshTokenExpiry: JWT_REFRESH_TOKEN_EXPIRY,
    },
    server: {
      port,
      nodeEnv: NODE_ENV as 'development' | 'production' | 'test',
    },
  };
}
