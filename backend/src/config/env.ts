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
  mimo: {
    apiKey?: string;
    apiBase?: string;
    llmModel: string;
    ttsModel: string;
    ttsVoice: string;
  };
  deepseek: {
    apiKey?: string;
    apiBase: string;
    llmModel: string;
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

  if (NODE_ENV === 'production' && process.env.AUTH_BYPASS?.trim().toLowerCase() === 'true') {
    throw new Error('AUTH_BYPASS=true is not allowed in production');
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
  const MIMO_API_KEY = process.env.MIMO_API_KEY;
  const MIMO_API_BASE = process.env.MIMO_API_BASE;
  const MIMO_LLM_MODEL = process.env.MIMO_LLM_MODEL || 'mimo-v2.5';
  const MIMO_TTS_MODEL = process.env.MIMO_TTS_MODEL || 'mimo-v2-tts';
  const MIMO_TTS_VOICE = process.env.MIMO_TTS_VOICE || 'mimo_default';
  const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
  const DEEPSEEK_API_BASE = process.env.DEEPSEEK_API_BASE || 'https://api.deepseek.com';
  const DEEPSEEK_LLM_MODEL = process.env.DEEPSEEK_LLM_MODEL || 'deepseek-v4-flash';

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
    mimo: {
      apiKey: MIMO_API_KEY,
      apiBase: MIMO_API_BASE,
      llmModel: MIMO_LLM_MODEL,
      ttsModel: MIMO_TTS_MODEL,
      ttsVoice: MIMO_TTS_VOICE,
    },
    deepseek: {
      apiKey: DEEPSEEK_API_KEY,
      apiBase: DEEPSEEK_API_BASE,
      llmModel: DEEPSEEK_LLM_MODEL,
    },
  };
}
