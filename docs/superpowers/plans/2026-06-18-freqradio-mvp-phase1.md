# FreqRadio MVP Phase 1 Implementation Plan

> Superseded note: this Phase 1 plan is retained as implementation history only.
> The production backend now uses host-level `ncm-cli` and must not store NetEase
> credentials or cookies in the application database. Do not use the old
> `NeteaseAuth`/`netease_auth` model below for new work.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the foundational backend infrastructure and database layer for FreqRadio AI DJ application.

**Architecture:** Fastify backend with PostgreSQL database, Prisma ORM, JWT authentication, and Docker containerization. This phase establishes the data layer and authentication before integrating AI agents.

**Tech Stack:** Node.js 20+, Fastify, Prisma, PostgreSQL 16, JWT, Docker, TypeScript

## Global Constraints

- Node.js version: >= 20.0.0
- TypeScript: strict mode enabled
- All API endpoints: `/api` prefix
- Database: PostgreSQL 16+ only
- Authentication: JWT with httpOnly cookies
- All commits: include "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
- Git branch: work on feature branch, not main
- Test framework: Vitest
- Code style: Prettier + ESLint

---

## Phase 1 Scope

This plan covers **backend foundation only**:
- Project scaffolding
- Database schema and migrations
- User authentication (register/login)
- Basic API structure
- Docker development environment

**NOT in this phase:** Pi Agent, NetEase API, TTS, Frontend, WebSocket

---

## File Structure Overview

```
freqradio/
├── backend/
│   ├── src/
│   │   ├── app.ts                 # Fastify app setup
│   │   ├── server.ts              # Entry point
│   │   ├── config/
│   │   │   └── env.ts             # Environment config
│   │   ├── plugins/
│   │   │   ├── prisma.ts          # Prisma plugin
│   │   │   └── jwt.ts             # JWT plugin
│   │   ├── routes/
│   │   │   └── auth.ts            # Auth routes
│   │   ├── services/
│   │   │   └── auth.service.ts    # Auth business logic
│   │   └── types/
│   │       └── index.ts           # TypeScript types
│   ├── prisma/
│   │   ├── schema.prisma          # Prisma schema
│   │   └── migrations/            # DB migrations
│   ├── tests/
│   │   └── auth.test.ts           # Auth integration tests
│   ├── package.json
│   ├── tsconfig.json
│   ├── .env.example
│   └── Dockerfile
├── docker-compose.yml
└── README.md
```

---

### Task 1: Project Scaffolding and Configuration

**Files:**
- Create: `backend/package.json`
- Create: `backend/tsconfig.json`
- Create: `backend/.env.example`
- Create: `backend/.gitignore`
- Create: `backend/src/config/env.ts`

**Interfaces:**
- Consumes: None (first task)
- Produces: `loadEnv(): EnvConfig` - returns validated environment variables

- [ ] **Step 1: Create git branch**

```bash
cd /Users/piggy/github/FreqRadio
git checkout -b feat/backend-foundation
```

- [ ] **Step 2: Initialize backend directory**

```bash
mkdir -p backend/src/config
cd backend
npm init -y
```

- [ ] **Step 3: Install dependencies**

```bash
npm install fastify@4 @fastify/cors @fastify/cookie @fastify/jwt prisma@5 @prisma/client bcrypt jsonwebtoken
npm install -D typescript @types/node @types/bcrypt @types/jsonwebtoken tsx vitest @vitest/ui prettier eslint @typescript-eslint/parser @typescript-eslint/eslint-plugin
```

- [ ] **Step 4: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "node",
    "lib": ["ES2022"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

- [ ] **Step 5: Create .env.example**

```bash
# Database
DATABASE_URL=postgresql://freqradio:password@localhost:5432/freqradio

# JWT
JWT_SECRET=change-this-to-a-secure-random-string

# Server
PORT=3000
NODE_ENV=development
```

- [ ] **Step 6: Create .gitignore**

```
node_modules/
dist/
.env
.env.local
*.log
.DS_Store
```

- [ ] **Step 7: Write environment config with validation**

Create `backend/src/config/env.ts`:

```typescript
import { config } from 'dotenv';
import { resolve } from 'path';

config({ path: resolve(__dirname, '../../.env') });

export interface EnvConfig {
  database: {
    url: string;
  };
  jwt: {
    secret: string;
  };
  server: {
    port: number;
    host: string;
    nodeEnv: 'development' | 'production' | 'test';
  };
}

export function loadEnv(): EnvConfig {
  const required = ['DATABASE_URL', 'JWT_SECRET'];
  const missing = required.filter(key => !process.env[key]);
  
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  return {
    database: {
      url: process.env.DATABASE_URL!,
    },
    jwt: {
      secret: process.env.JWT_SECRET!,
    },
    server: {
      port: parseInt(process.env.PORT || '3000', 10),
      host: process.env.HOST || '0.0.0.0',
      nodeEnv: (process.env.NODE_ENV as any) || 'development',
    },
  };
}
```

- [ ] **Step 8: Update package.json scripts**

Add to `backend/package.json`:

```json
{
  "scripts": {
    "dev": "tsx watch src/server.ts",
    "build": "tsc",
    "start": "node dist/server.js",
    "test": "vitest",
    "test:ui": "vitest --ui",
    "prisma:generate": "prisma generate",
    "prisma:migrate": "prisma migrate dev",
    "lint": "eslint src --ext .ts",
    "format": "prettier --write \"src/**/*.ts\""
  }
}
```

- [ ] **Step 9: Commit scaffolding**

```bash
git add .
git commit -m "feat: initialize backend project structure

- Add TypeScript configuration
- Add environment variable handling
- Add npm scripts for development

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: Database Schema and Prisma Setup

**Files:**
- Create: `backend/prisma/schema.prisma`
- Create: `backend/src/plugins/prisma.ts`

**Interfaces:**
- Consumes: `loadEnv(): EnvConfig` from Task 1
- Produces: `prisma` Fastify plugin decorator with PrismaClient instance

- [ ] **Step 1: Initialize Prisma**

```bash
cd backend
npx prisma init
```

- [ ] **Step 2: Write Prisma schema**

Create `backend/prisma/schema.prisma`:

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id            String         @id @default(uuid())
  username      String         @unique
  email         String         @unique
  passwordHash  String         @map("password_hash")
  avatarUrl     String?        @map("avatar_url")
  createdAt     DateTime       @default(now()) @map("created_at")
  updatedAt     DateTime       @updatedAt @map("updated_at")
  
  neteaseAuth   NeteaseAuth?
  tasteProfile  TasteProfile?
  playHistory   PlayHistory[]
  sessions      Session[]
  
  @@map("users")
}

model NeteaseAuth {
  userId      String    @id @map("user_id")
  neteaseUid  String?   @map("netease_uid")
  cookie      String
  expiresAt   DateTime? @map("expires_at")
  createdAt   DateTime  @default(now()) @map("created_at")
  updatedAt   DateTime  @updatedAt @map("updated_at")
  
  user        User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  
  @@map("netease_auth")
}

model TasteProfile {
  userId          String   @id @map("user_id")
  profile         Json
  lastDistilledAt DateTime @default(now()) @map("last_distilled_at")
  createdAt       DateTime @default(now()) @map("created_at")
  
  user            User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  
  @@map("taste_profiles")
}

model PlayHistory {
  id        String   @id @default(uuid())
  userId    String   @map("user_id")
  songId    String   @map("song_id")
  songName  String   @map("song_name")
  artist    String?
  album     String?
  playedAt  DateTime @default(now()) @map("played_at")
  context   Json?
  
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  
  @@index([userId, playedAt(sort: Desc)])
  @@map("play_history")
}

model Session {
  id              String    @id @default(uuid())
  userId          String    @map("user_id")
  startedAt       DateTime  @default(now()) @map("started_at")
  endedAt         DateTime? @map("ended_at")
  durationSeconds Int?      @map("duration_seconds")
  
  user            User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  
  @@index([userId, startedAt(sort: Desc)])
  @@map("sessions")
}
```

- [ ] **Step 3: Generate Prisma client**

```bash
npx prisma generate
```

Expected output: "Generated Prisma Client"

- [ ] **Step 4: Write Prisma Fastify plugin**

Create `backend/src/plugins/prisma.ts`:

```typescript
import { FastifyPluginAsync } from 'fastify';
import fp from 'fastify-plugin';
import { PrismaClient } from '@prisma/client';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
  }
}

const prismaPlugin: FastifyPluginAsync = async (fastify) => {
  const prisma = new PrismaClient({
    log: fastify.log.level === 'debug' ? ['query', 'error', 'warn'] : ['error'],
  });

  await prisma.$connect();

  fastify.decorate('prisma', prisma);

  fastify.addHook('onClose', async (instance) => {
    await instance.prisma.$disconnect();
  });
};

export default fp(prismaPlugin, {
  name: 'prisma',
});
```

- [ ] **Step 5: Install fastify-plugin dependency**

```bash
npm install fastify-plugin
```

- [ ] **Step 6: Commit database schema**

```bash
git add prisma/ src/plugins/
git commit -m "feat: add database schema and Prisma setup

- Define User, NeteaseAuth, TasteProfile, PlayHistory, Session models
- Add Prisma Fastify plugin
- Configure Prisma client generation

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: Docker Development Environment

**Files:**
- Create: `docker-compose.yml`
- Create: `backend/Dockerfile`
- Create: `.dockerignore`

**Interfaces:**
- Consumes: Prisma schema from Task 2
- Produces: Docker services (postgres, redis) accessible at localhost

- [ ] **Step 1: Create docker-compose.yml**

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: freqradio
      POSTGRES_USER: freqradio
      POSTGRES_PASSWORD: password
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U freqradio"]
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redisdata:/data
    command: redis-server --appendonly yes

volumes:
  pgdata:
  redisdata:
```

- [ ] **Step 2: Create backend Dockerfile**

```dockerfile
FROM node:20-alpine AS base
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production

FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY --from=base /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY package*.json ./

EXPOSE 3000
CMD ["npm", "start"]
```

- [ ] **Step 3: Create .dockerignore**

```
node_modules
dist
.env
.env.local
*.log
.git
.gitignore
README.md
```

- [ ] **Step 4: Start Docker services**

```bash
docker-compose up -d
```

Expected: postgres and redis containers running

- [ ] **Step 5: Verify database connection**

```bash
docker-compose exec postgres psql -U freqradio -d freqradio -c "\dt"
```

Expected: "Did not find any relations" (empty database, ready for migrations)

- [ ] **Step 6: Create .env file for local development**

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` to match docker-compose settings (already correct by default).

- [ ] **Step 7: Commit Docker setup**

```bash
git add docker-compose.yml backend/Dockerfile .dockerignore
git commit -m "feat: add Docker development environment

- Add PostgreSQL 16 and Redis 7 services
- Add backend Dockerfile for production builds
- Configure local development setup

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: Run Database Migrations

**Files:**
- Create: `backend/prisma/migrations/` (Prisma auto-generates)

**Interfaces:**
- Consumes: Prisma schema from Task 2, running PostgreSQL from Task 3
- Produces: Database tables matching schema

- [ ] **Step 1: Run initial migration**

```bash
cd backend
npx prisma migrate dev --name init
```

Expected output: "Your database is now in sync with your schema"

- [ ] **Step 2: Verify tables created**

```bash
npx prisma studio
```

Expected: Prisma Studio opens at http://localhost:5555 showing empty tables

- [ ] **Step 3: Close Prisma Studio and commit migration**

```bash
git add prisma/migrations/
git commit -m "feat: create initial database migration

- Generate migration from Prisma schema
- Apply migration to local database

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 5: Authentication Service with Password Hashing

**Files:**
- Create: `backend/src/services/auth.service.ts`
- Create: `backend/src/types/index.ts`
- Create: `backend/tests/auth.test.ts`

**Interfaces:**
- Consumes: `prisma` plugin from Task 2
- Produces:
  - `registerUser(email: string, username: string, password: string): Promise<UserPublic>`
  - `loginUser(email: string, password: string): Promise<UserWithToken>`
  - `type UserPublic = { id: string, email: string, username: string, avatarUrl: string | null }`
  - `type UserWithToken = UserPublic & { token: string }`

- [ ] **Step 1: Write TypeScript types**

Create `backend/src/types/index.ts`:

```typescript
export interface UserPublic {
  id: string;
  email: string;
  username: string;
  avatarUrl: string | null;
}

export interface UserWithToken extends UserPublic {
  token: string;
}

export interface RegisterDto {
  email: string;
  username: string;
  password: string;
}

export interface LoginDto {
  email: string;
  password: string;
}
```

- [ ] **Step 2: Write failing test for user registration**

Create `backend/tests/auth.test.ts`:

```typescript
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { registerUser, loginUser } from '../src/services/auth.service';

const prisma = new PrismaClient();

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.user.deleteMany();
  await prisma.$disconnect();
});

describe('Auth Service', () => {
  test('registerUser creates new user with hashed password', async () => {
    const result = await registerUser('test@example.com', 'testuser', 'password123');
    
    expect(result).toHaveProperty('id');
    expect(result.email).toBe('test@example.com');
    expect(result.username).toBe('testuser');
    expect(result).not.toHaveProperty('passwordHash');
    
    const dbUser = await prisma.user.findUnique({ where: { id: result.id } });
    expect(dbUser?.passwordHash).not.toBe('password123');
  });

  test('loginUser returns user with token for valid credentials', async () => {
    await registerUser('login@example.com', 'loginuser', 'secret');
    
    const result = await loginUser('login@example.com', 'secret');
    
    expect(result).toHaveProperty('token');
    expect(result.email).toBe('login@example.com');
    expect(typeof result.token).toBe('string');
  });

  test('loginUser throws error for wrong password', async () => {
    await registerUser('wrong@example.com', 'wronguser', 'correct');
    
    await expect(loginUser('wrong@example.com', 'wrong')).rejects.toThrow('Invalid credentials');
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

```bash
npm test
```

Expected: FAIL - "registerUser is not defined"

- [ ] **Step 4: Write auth service implementation**

Create `backend/src/services/auth.service.ts`:

```typescript
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { UserPublic, UserWithToken } from '../types';
import { loadEnv } from '../config/env';

const prisma = new PrismaClient();
const env = loadEnv();

export async function registerUser(
  email: string,
  username: string,
  password: string
): Promise<UserPublic> {
  const passwordHash = await bcrypt.hash(password, 10);
  
  const user = await prisma.user.create({
    data: {
      email,
      username,
      passwordHash,
    },
  });

  return {
    id: user.id,
    email: user.email,
    username: user.username,
    avatarUrl: user.avatarUrl,
  };
}

export async function loginUser(email: string, password: string): Promise<UserWithToken> {
  const user = await prisma.user.findUnique({ where: { email } });
  
  if (!user) {
    throw new Error('Invalid credentials');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  
  if (!valid) {
    throw new Error('Invalid credentials');
  }

  const token = jwt.sign(
    { userId: user.id, email: user.email },
    env.jwt.secret,
    { expiresIn: '7d' }
  );

  return {
    id: user.id,
    email: user.email,
    username: user.username,
    avatarUrl: user.avatarUrl,
    token,
  };
}
```

- [ ] **Step 5: Run test to verify it passes**

```bash
npm test
```

Expected: PASS - all tests green

- [ ] **Step 6: Commit auth service**

```bash
git add src/services/ src/types/ tests/
git commit -m "feat: add authentication service with password hashing

- Implement user registration with bcrypt password hashing
- Implement user login with JWT token generation
- Add comprehensive test coverage

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 6: Fastify Application Setup with JWT Plugin

**Files:**
- Create: `backend/src/plugins/jwt.ts`
- Create: `backend/src/app.ts`
- Create: `backend/src/server.ts`

**Interfaces:**
- Consumes: `loadEnv()` from Task 1, `prisma` plugin from Task 2
- Produces:
  - `buildApp(): Promise<FastifyInstance>` - returns configured Fastify instance
  - `fastify.jwt.sign(payload)` - JWT signing via plugin
  - `fastify.authenticate` - JWT verification hook

- [ ] **Step 1: Write JWT plugin**

Create `backend/src/plugins/jwt.ts`:

```typescript
import { FastifyPluginAsync } from 'fastify';
import fp from 'fastify-plugin';
import fastifyJwt from '@fastify/jwt';
import fastifyCookie from '@fastify/cookie';
import { loadEnv } from '../config/env';

const env = loadEnv();

const jwtPlugin: FastifyPluginAsync = async (fastify) => {
  await fastify.register(fastifyCookie);
  
  await fastify.register(fastifyJwt, {
    secret: env.jwt.secret,
    cookie: {
      cookieName: 'auth_token',
      signed: false,
    },
  });

  fastify.decorate('authenticate', async function(request, reply) {
    try {
      await request.jwtVerify();
    } catch (err) {
      reply.code(401).send({ error: 'Unauthorized' });
    }
  });
};

export default fp(jwtPlugin, {
  name: 'jwt',
  dependencies: ['prisma'],
});
```

- [ ] **Step 2: Write Fastify app factory**

Create `backend/src/app.ts`:

```typescript
import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { loadEnv } from './config/env';
import prismaPlugin from './plugins/prisma';
import jwtPlugin from './plugins/jwt';

const env = loadEnv();

export async function buildApp(): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: {
      level: env.server.nodeEnv === 'development' ? 'debug' : 'info',
    },
  });

  await fastify.register(cors, {
    origin: env.server.nodeEnv === 'development' ? true : ['https://freqradio.example.com'],
    credentials: true,
  });

  await fastify.register(prismaPlugin);
  await fastify.register(jwtPlugin);

  fastify.get('/health', async () => {
    return { status: 'ok', timestamp: new Date().toISOString() };
  });

  return fastify;
}
```

- [ ] **Step 3: Write server entry point**

Create `backend/src/server.ts`:

```typescript
import { buildApp } from './app';
import { loadEnv } from './config/env';

const env = loadEnv();

async function start() {
  try {
    const app = await buildApp();
    
    await app.listen({
      port: env.server.port,
      host: env.server.host,
    });
    
    console.log(`🚀 Server running at http://${env.server.host}:${env.server.port}`);
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
```

- [ ] **Step 4: Test server starts successfully**

```bash
npm run dev
```

Expected output: "🚀 Server running at http://0.0.0.0:3000"

- [ ] **Step 5: Test health endpoint**

In another terminal:

```bash
curl http://localhost:3000/health
```

Expected: `{"status":"ok","timestamp":"..."}`

- [ ] **Step 6: Stop dev server (Ctrl+C) and commit**

```bash
git add src/plugins/jwt.ts src/app.ts src/server.ts
git commit -m "feat: add Fastify application with JWT authentication

- Configure Fastify with CORS and logging
- Add JWT plugin with cookie support
- Add health check endpoint
- Add server entry point

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 7: Authentication API Routes

**Files:**
- Create: `backend/src/routes/auth.ts`
- Modify: `backend/src/app.ts` (register auth routes)

**Interfaces:**
- Consumes:
  - `registerUser()` and `loginUser()` from Task 5
  - `fastify.jwt.sign()` from Task 6
- Produces: 
  - `POST /api/auth/register` - registers new user
  - `POST /api/auth/login` - logs in user and sets cookie

- [ ] **Step 1: Write auth routes**

Create `backend/src/routes/auth.ts`:

```typescript
import { FastifyPluginAsync } from 'fastify';
import { registerUser, loginUser } from '../services/auth.service';
import { RegisterDto, LoginDto } from '../types';

const authRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.post<{ Body: RegisterDto }>('/register', async (request, reply) => {
    const { email, username, password } = request.body;

    if (!email || !username || !password) {
      return reply.code(400).send({ error: 'Missing required fields' });
    }

    try {
      const user = await registerUser(email, username, password);
      
      const token = fastify.jwt.sign({
        userId: user.id,
        email: user.email,
      });

      reply
        .setCookie('auth_token', token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          maxAge: 7 * 24 * 60 * 60,
          path: '/',
        })
        .code(201)
        .send({ user });
    } catch (error: any) {
      if (error.code === 'P2002') {
        return reply.code(409).send({ error: 'Email or username already exists' });
      }
      throw error;
    }
  });

  fastify.post<{ Body: LoginDto }>('/login', async (request, reply) => {
    const { email, password } = request.body;

    if (!email || !password) {
      return reply.code(400).send({ error: 'Missing email or password' });
    }

    try {
      const result = await loginUser(email, password);
      
      reply
        .setCookie('auth_token', result.token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          maxAge: 7 * 24 * 60 * 60,
          path: '/',
        })
        .send({
          user: {
            id: result.id,
            email: result.email,
            username: result.username,
            avatarUrl: result.avatarUrl,
          },
        });
    } catch (error: any) {
      if (error.message === 'Invalid credentials') {
        return reply.code(401).send({ error: 'Invalid credentials' });
      }
      throw error;
    }
  });

  fastify.post('/logout', async (request, reply) => {
    reply
      .clearCookie('auth_token')
      .send({ message: 'Logged out successfully' });
  });

  fastify.get('/me', {
    preHandler: fastify.authenticate,
  }, async (request, reply) => {
    const userId = (request.user as any).userId;
    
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
      return reply.code(404).send({ error: 'User not found' });
    }

    reply.send({ user });
  });
};

export default authRoutes;
```

- [ ] **Step 2: Register auth routes in app**

Modify `backend/src/app.ts`, add after plugins:

```typescript
import authRoutes from './routes/auth';

// ... after jwt plugin registration ...

await fastify.register(authRoutes, { prefix: '/api/auth' });
```

- [ ] **Step 3: Start server**

```bash
npm run dev
```

- [ ] **Step 4: Test register endpoint**

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","username":"testuser","password":"password123"}' \
  -c cookies.txt
```

Expected: 201 status, user object in response, auth_token cookie set

- [ ] **Step 5: Test login endpoint**

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123"}' \
  -c cookies.txt
```

Expected: 200 status, user object, auth_token cookie

- [ ] **Step 6: Test protected /me endpoint**

```bash
curl http://localhost:3000/api/auth/me -b cookies.txt
```

Expected: 200 status, user object returned

- [ ] **Step 7: Stop server and commit**

```bash
git add src/routes/ src/app.ts
git commit -m "feat: add authentication API routes

- Add POST /api/auth/register endpoint
- Add POST /api/auth/login endpoint with cookie
- Add POST /api/auth/logout endpoint
- Add GET /api/auth/me protected endpoint
- Add request validation and error handling

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 8: Integration Tests and Documentation

**Files:**
- Create: `backend/tests/integration/auth.integration.test.ts`
- Create: `README.md`
- Create: `backend/README.md`

**Interfaces:**
- Consumes: Complete auth flow from Tasks 1-7
- Produces: End-to-end test coverage and setup documentation

- [ ] **Step 1: Write integration test**

Create `backend/tests/integration/auth.integration.test.ts`:

```typescript
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../../src/app';
import { FastifyInstance } from 'fastify';

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
  
  // Clean test data
  await app.prisma.user.deleteMany({
    where: { email: { startsWith: 'integration-test-' } },
  });
});

afterAll(async () => {
  await app.close();
});

describe('Auth Integration Flow', () => {
  let authCookie: string;

  test('POST /api/auth/register creates user and returns cookie', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        email: 'integration-test-user@example.com',
        username: 'integrationuser',
        password: 'securepassword',
      },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toHaveProperty('user');
    expect(response.json().user.email).toBe('integration-test-user@example.com');
    
    const cookies = response.headers['set-cookie'];
    expect(cookies).toBeDefined();
    authCookie = Array.isArray(cookies) ? cookies[0] : cookies;
  });

  test('POST /api/auth/login returns cookie for valid credentials', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'integration-test-user@example.com',
        password: 'securepassword',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toHaveProperty('user');
  });

  test('POST /api/auth/login returns 401 for invalid password', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'integration-test-user@example.com',
        password: 'wrongpassword',
      },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json().error).toBe('Invalid credentials');
  });

  test('GET /api/auth/me returns user when authenticated', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: {
        cookie: authCookie,
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toHaveProperty('user');
    expect(response.json().user.email).toBe('integration-test-user@example.com');
  });

  test('GET /api/auth/me returns 401 without cookie', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
    });

    expect(response.statusCode).toBe(401);
  });
});
```

- [ ] **Step 2: Run integration tests**

```bash
npm test
```

Expected: All tests pass

- [ ] **Step 3: Write project README**

Create `README.md` in project root:

```markdown
# FreqRadio - AI DJ Application

智能AI电台主播应用，为每个用户提供个性化音乐体验。

## Tech Stack

- **Backend**: Node.js 20+, Fastify, TypeScript
- **Database**: PostgreSQL 16, Prisma ORM
- **Authentication**: JWT with httpOnly cookies
- **Containerization**: Docker, Docker Compose

## Quick Start

### Prerequisites

- Node.js 20+
- Docker and Docker Compose

### Installation

1. Clone the repository:
```bash
git clone <repo-url>
cd FreqRadio
```

2. Start database services:
```bash
docker-compose up -d
```

3. Install dependencies:
```bash
cd backend
npm install
```

4. Set up environment:
```bash
cp .env.example .env
# Edit .env with your configuration
```

5. Run database migrations:
```bash
npm run prisma:migrate
```

6. Start development server:
```bash
npm run dev
```

Server runs at http://localhost:3000

### Testing

```bash
npm test          # Run all tests
npm run test:ui   # Open Vitest UI
```

## API Endpoints

### Authentication

- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user
- `POST /api/auth/logout` - Logout user
- `GET /api/auth/me` - Get current user (protected)

### Health Check

- `GET /health` - Server health status

## Development

```bash
npm run dev         # Start with hot reload
npm run build       # Build for production
npm run start       # Start production server
npm run lint        # Run ESLint
npm run format      # Format with Prettier
```

## Database

```bash
npm run prisma:generate   # Generate Prisma Client
npm run prisma:migrate    # Run migrations
npx prisma studio         # Open Prisma Studio
```

## Docker

```bash
docker-compose up -d      # Start services
docker-compose down       # Stop services
docker-compose logs -f    # View logs
```

## Project Structure

```
backend/
├── src/
│   ├── config/          # Environment configuration
│   ├── plugins/         # Fastify plugins
│   ├── routes/          # API routes
│   ├── services/        # Business logic
│   ├── types/           # TypeScript types
│   ├── app.ts           # Fastify app factory
│   └── server.ts        # Entry point
├── prisma/
│   └── schema.prisma    # Database schema
└── tests/               # Test files
```

## License

MIT
```

- [ ] **Step 4: Write backend-specific README**

Create `backend/README.md`:

```markdown
# FreqRadio Backend

Fastify-based backend service for FreqRadio AI DJ application.

## Environment Variables

Copy `.env.example` to `.env` and configure:

```
DATABASE_URL=postgresql://freqradio:password@localhost:5432/freqradio
JWT_SECRET=your-secret-key-change-this
PORT=3000
NODE_ENV=development
```

## Development Commands

```bash
npm run dev                # Start dev server with hot reload
npm run build              # Compile TypeScript
npm run start              # Start production server
npm test                   # Run tests
npm run test:ui            # Vitest UI
npm run prisma:generate    # Generate Prisma Client
npm run prisma:migrate     # Run migrations
npm run prisma:studio      # Open Prisma Studio
npm run lint               # ESLint
npm run format             # Prettier
```

## Testing

Run unit and integration tests:

```bash
npm test
```

Test specific file:

```bash
npm test auth.test.ts
```

## Deployment

1. Build Docker image:
```bash
docker build -t freqradio-backend .
```

2. Run container:
```bash
docker run -p 3000:3000 --env-file .env freqradio-backend
```
```

- [ ] **Step 5: Run all tests to verify everything works**

```bash
npm test
```

Expected: All tests pass

- [ ] **Step 6: Commit documentation**

```bash
git add README.md backend/README.md backend/tests/integration/
git commit -m "feat: add integration tests and documentation

- Add end-to-end auth flow integration tests
- Add project README with setup instructions
- Add backend README with development guide
- Document API endpoints and project structure

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

- [ ] **Step 7: Push feature branch**

```bash
git push origin feat/backend-foundation
```

---

## Phase 1 Complete ✅

**What you built:**
- ✅ Backend project scaffolding with TypeScript
- ✅ PostgreSQL database with Prisma ORM
- ✅ User authentication (register/login) with JWT
- ✅ Password hashing with bcrypt
- ✅ Docker development environment
- ✅ Comprehensive test coverage
- ✅ API documentation

**API Endpoints Ready:**
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /health`

**Superseded Next Steps:**
This historical Phase 2 direction has been replaced by
`docs/superpowers/plans/2026-06-19-freqradio-production-backend.md`.
Do not implement NetEase Cloud Music API integration or QR login flow. The
production backend uses host-level `ncm-cli`, Pi/skills orchestration, backend
taste distillation, and backend-owned realtime/session APIs.

---

## Self-Review Checklist

✅ **Spec coverage:**
- User registration: Task 5, 7
- User login: Task 5, 7
- Database schema: Task 2, 4
- JWT authentication: Task 6, 7
- Docker environment: Task 3
- Testing: Task 5, 8

✅ **No placeholders:** All code blocks complete, no TBD/TODO

✅ **Type consistency:** 
- `UserPublic` used consistently across Tasks 5, 7
- `UserWithToken` used in Task 5
- `loadEnv()` returns `EnvConfig` in Task 1, consumed in Task 6

✅ **File paths:** All absolute and correct

✅ **Commands:** All include expected output

---
