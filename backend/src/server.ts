/**
 * Server Entry Point
 *
 * Starts the Fastify server and handles graceful shutdown.
 */

import dotenv from 'dotenv';

// Load environment variables from .env file
dotenv.config();

import { buildApp } from './app.js';
import { loadEnv } from './config/env.js';

async function start() {
  try {
    const config = loadEnv();
    const app = await buildApp();

    // Start listening
    await app.listen({
      port: config.server.port,
      host: '0.0.0.0', // Listen on all interfaces
    });

    app.log.info(
      `FreqRadio server listening on http://localhost:${config.server.port}`
    );

    // Graceful shutdown handlers
    const signals = ['SIGINT', 'SIGTERM'];
    signals.forEach((signal) => {
      process.on(signal, async () => {
        app.log.info(`Received ${signal}, closing server gracefully...`);
        await app.close();
        process.exit(0);
      });
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
