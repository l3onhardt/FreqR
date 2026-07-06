# FreqRadio

Local-first AI DJ harness for NetEase Cloud Music. FreqRadio runs beside a
host-installed `ncm-cli`: the web UI is the DJ/control surface, while music
playback happens on the host machine that is logged in to NetEase Cloud Music.

It is not a browser music-streaming service. If you deploy the backend on a
remote server, `ncm-cli play` plays on that server, not in the user's browser.

## Prerequisites

- Node.js 20+
- Docker & Docker Compose
- PostgreSQL 16+ (via Docker)
- Redis 7+ (via Docker, diagnostics/degraded features)

## Getting Started

### 1. Start Docker Services

Make sure Docker Desktop is running, then start the database services:

```bash
docker-compose up -d
```

This will start:
- PostgreSQL 16 on port 5432
- Redis 7 on port 6379

Verify services are healthy:

```bash
docker-compose ps
```

### 2. Configure Environment

```bash
cd backend
cp .env.example .env
```

The default `.env` is configured to work with the Docker services.

### 3. Install Dependencies

```bash
cd backend
npm install
```

### 4. Run Database Migrations

```bash
npm run prisma:migrate
```

### 5. Start Development Server

```bash
npm run dev
```

The API will be available at `http://localhost:3000`.

## Docker Commands

```bash
# Start services
docker-compose up -d

# Stop services
docker-compose down

# View logs
docker-compose logs -f

# Access PostgreSQL CLI
docker-compose exec postgres psql -U freqradio -d freqradio

# Access Redis CLI
docker-compose exec redis redis-cli

# Restart services
docker-compose restart

# Remove all data (destructive)
docker-compose down -v
```

## API Endpoints

### Health Check
- `GET /health` - Server health status

### Authentication (`/api/auth`)
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user
- `POST /api/auth/logout` - Logout user
- `GET /api/auth/me` - Get current user (protected)

### Music CLI (`/api/music`)
- `GET /api/music/status` - Check whether local `ncm-cli` is installed, configured, and logged in
- `GET /api/music/capabilities` - Discover backend CLI command capabilities when setup allows

### Radio DJ (`/api/radio`)
- `POST /api/radio/sessions` - Create a radio session
- `GET /api/radio/sessions/:id` - Read a session snapshot
- `POST /api/radio/sessions/:id/request` - Send a user music request
- `POST /api/radio/sessions/:id/actions` - Send a quick action
- `POST /api/radio/sessions/:id/progress` - Report playback progress
- `WS /api/radio/live/:sessionId` - Realtime radio events

### Taste (`/api/taste`)
- `POST /api/taste/distill` - Run backend-owned taste distillation
- `GET /api/taste/profile` - Read the authenticated user's saved taste profile

Radio and taste routes use the existing authenticated app session. Frontend code
must not send `userId` in those request bodies or query strings.

### Operations (`/api/ops`)
- `GET /api/ops/health` - Component health for database, Redis, CLI, Pi, and TTS

See [backend/README.md](backend/README.md) for detailed API documentation.
Frontend handoff lives at [docs/frontend-handoff/freqradio-backend-contract.md](docs/frontend-handoff/freqradio-backend-contract.md).

## Project Structure

```
FreqRadio/
├── backend/              # Node.js/Fastify API
│   ├── src/
│   │   ├── config/      # Environment configuration
│   │   ├── plugins/     # Fastify plugins (Prisma, JWT)
│   │   ├── routes/      # API route handlers
│   │   ├── services/    # Business logic
│   │   ├── types/       # TypeScript types
│   │   ├── app.ts       # Fastify app factory
│   │   └── server.ts    # Server entry point
│   ├── tests/
│   │   ├── integration/ # Integration tests
│   │   └── *.test.ts    # Unit tests
│   ├── prisma/
│   │   ├── schema.prisma # Database schema
│   │   └── migrations/  # Migration history
│   ├── Dockerfile       # Production build
│   ├── README.md        # Backend documentation
│   └── package.json
├── docker-compose.yml   # Development services
└── README.md            # This file
```

## Development

```bash
# Run tests
npm run test

# Run tests in watch mode
npm test

# Run tests with UI
npm run test:ui

# Lint code
npm run lint

# Format code
npm run format

# Open Prisma Studio
npm run prisma:studio
```

## Features

- User authentication (registration, login, logout)
- JWT-based authorization with httpOnly cookies
- Local `ncm-cli` readiness checks for host NetEase Cloud Music playback
- Radio DJ session orchestration over the backend CLI execution layer
- Frontend/backend contract for Claude handoff
- Secure password hashing with bcrypt
- Protected API endpoints
- PostgreSQL database with Prisma ORM
- Comprehensive test coverage (unit + integration tests)

## Tech Stack

- **Backend**: Node.js 20+, Fastify 5.x, TypeScript 6.x
- **Database**: PostgreSQL 16, Prisma ORM
- **Cache**: Redis 7 (diagnostics/degraded features)
- **Auth**: JWT with bcrypt password hashing
- **Testing**: Vitest with integration tests
- **Development**: tsx for hot-reload, ESLint, Prettier
