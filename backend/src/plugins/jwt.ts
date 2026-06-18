/**
 * JWT Fastify Plugin
 *
 * Configures JWT authentication with cookie support.
 * Provides jwt.sign() and authenticate hook for protected routes.
 */

import { FastifyPluginAsync } from 'fastify';
import fastifyPlugin from 'fastify-plugin';
import fastifyJwt from '@fastify/jwt';
import fastifyCookie from '@fastify/cookie';
import { loadEnv } from '../config/env.js';

// Extend Fastify instance type to include authenticate decorator
declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: any, reply: any) => Promise<void>;
  }
}

const jwtPlugin: FastifyPluginAsync = async (fastify) => {
  // Load environment configuration
  const config = loadEnv();

  // Register cookie plugin (required for JWT cookies)
  await fastify.register(fastifyCookie);

  // Register JWT plugin
  await fastify.register(fastifyJwt, {
    secret: config.jwt.secret,
    sign: {
      expiresIn: config.jwt.accessTokenExpiry,
    },
    cookie: {
      cookieName: 'refreshToken',
      signed: false, // We handle JWT verification via JWT plugin
    },
  });

  // Add authenticate decorator for protected routes
  fastify.decorate('authenticate', async function (request: any, reply: any) {
    try {
      await request.jwtVerify();
    } catch (err) {
      reply.code(401).send({ error: 'Unauthorized', message: 'Invalid or missing token' });
    }
  });

  fastify.log.info('JWT plugin registered');
};

export default fastifyPlugin(jwtPlugin, {
  name: 'jwt',
});
