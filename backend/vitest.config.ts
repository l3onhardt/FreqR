import { defineConfig } from 'vitest/config';
import dotenv from 'dotenv';

// Load environment variables from .env file for tests
dotenv.config();

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    env: {
      DATABASE_URL:
        process.env.DATABASE_URL ?? 'postgresql://freqradio:password@localhost:5432/freqradio',
      JWT_SECRET: process.env.JWT_SECRET ?? 'test-secret-key',
      PORT: process.env.PORT ?? '3000',
      NODE_ENV: process.env.NODE_ENV ?? 'test',
      AUTH_BYPASS: process.env.AUTH_BYPASS ?? 'false',
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'dist/',
        '**/*.test.ts',
        '**/*.spec.ts',
      ],
    },
  },
});
