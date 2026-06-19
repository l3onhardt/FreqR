/**
 * Authentication API Routes
 *
 * Provides endpoints for user registration, login, logout, and profile retrieval.
 * All routes are prefixed with /api/auth.
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { registerUser, loginUser } from '../services/auth.service.js';

// Request body schemas
interface RegisterBody {
  email: string;
  username: string;
  password: string;
}

interface LoginBody {
  email: string;
  password: string;
}

// JSON Schema definitions for validation
const registerSchema = {
  body: {
    type: 'object',
    required: ['email', 'username', 'password'],
    properties: {
      email: { type: 'string', format: 'email' },
      username: { type: 'string', minLength: 3, maxLength: 30 },
      password: { type: 'string', minLength: 8 },
    },
  },
};

const loginSchema = {
  body: {
    type: 'object',
    required: ['email', 'password'],
    properties: {
      email: { type: 'string', format: 'email' },
      password: { type: 'string' },
    },
  },
};

/**
 * Register authentication routes
 */
export default async function authRoutes(fastify: FastifyInstance) {
  /**
   * POST /api/auth/register
   * Register a new user
   */
  fastify.post<{ Body: RegisterBody }>(
    '/register',
    { schema: registerSchema },
    async (request: FastifyRequest<{ Body: RegisterBody }>, reply: FastifyReply) => {
      try {
        const { email, username, password } = request.body;

        // Register user
        const user = await registerUser(fastify.prisma, email, username, password);

        // Generate JWT token
        const token = fastify.jwt.sign({
          sub: user.id,
          email: user.email,
        });

        // Set httpOnly cookie
        reply.setCookie('refreshToken', token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          path: '/',
          maxAge: 7 * 24 * 60 * 60, // 7 days in seconds
        });

        return reply.code(201).send({
          user,
          token,
        });
      } catch (error) {
        // Handle validation and duplicate errors
        if (error instanceof Error) {
          if (
            error.message.includes('already registered') ||
            error.message.includes('already taken')
          ) {
            return reply.code(409).send({
              error: 'Conflict',
              message: error.message,
            });
          }

          if (
            error.message.includes('Invalid email') ||
            error.message.includes('Password must') ||
            error.message.includes('Username must')
          ) {
            return reply.code(400).send({
              error: 'Bad Request',
              message: error.message,
            });
          }
        }

        // Generic server error
        fastify.log.error(error);
        return reply.code(500).send({
          error: 'Internal Server Error',
          message: 'Failed to register user',
        });
      }
    }
  );

  /**
   * POST /api/auth/login
   * Authenticate user and set JWT cookie
   */
  fastify.post<{ Body: LoginBody }>(
    '/login',
    { schema: loginSchema },
    async (request: FastifyRequest<{ Body: LoginBody }>, reply: FastifyReply) => {
      try {
        const { email, password } = request.body;

        // Authenticate user
        const userWithToken = await loginUser(fastify.prisma, email, password);

        // Set httpOnly cookie
        reply.setCookie('refreshToken', userWithToken.token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          path: '/',
          maxAge: 7 * 24 * 60 * 60, // 7 days in seconds
        });

        return reply.send({
          user: {
            id: userWithToken.id,
            email: userWithToken.email,
            username: userWithToken.username,
            avatarUrl: userWithToken.avatarUrl,
          },
          token: userWithToken.token,
        });
      } catch (error) {
        // Handle authentication errors
        if (error instanceof Error && error.message.includes('Invalid credentials')) {
          return reply.code(401).send({
            error: 'Unauthorized',
            message: 'Invalid email or password',
          });
        }

        // Generic server error
        fastify.log.error(error);
        return reply.code(500).send({
          error: 'Internal Server Error',
          message: 'Failed to login',
        });
      }
    }
  );

  /**
   * POST /api/auth/logout
   * Clear authentication cookie
   */
  fastify.post('/logout', async (_request: FastifyRequest, reply: FastifyReply) => {
    reply.clearCookie('refreshToken', {
      path: '/',
    });

    return reply.send({
      message: 'Logged out successfully',
    });
  });

  /**
   * GET /api/auth/me
   * Get current authenticated user
   * Protected route - requires valid JWT
   */
  fastify.get(
    '/me',
    {
      onRequest: [fastify.authenticate],
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        // Extract user ID from JWT payload
        const userId = request.user.sub;

        // Fetch user from database
        const user = await fastify.prisma.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            email: true,
            username: true,
            avatarUrl: true,
          },
        });

        if (!user) {
          return reply.code(404).send({
            error: 'Not Found',
            message: 'User not found',
          });
        }

        return reply.send({ user });
      } catch (error) {
        fastify.log.error(error);
        return reply.code(500).send({
          error: 'Internal Server Error',
          message: 'Failed to fetch user',
        });
      }
    }
  );
}
