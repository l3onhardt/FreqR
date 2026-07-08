# FreqRadio Backend

Backend API for a local-first AI DJ harness. The backend invokes the
host-installed `ncm-cli`; music plays on the host machine, while the browser
renders DJ speech, status, and controls. This backend does not stream NetEase
audio to browsers.

## Tech Stack

- **Runtime**: Node.js 20+
- **Framework**: Fastify 5.x
- **Language**: TypeScript 6.x
- **Database**: PostgreSQL 16 with Prisma ORM
- **Authentication**: JWT with bcrypt password hashing
- **Music execution**: Host-installed `ncm-cli` (`@music163/ncm-cli`)
- **Testing**: Vitest with integration tests
- **Development**: tsx for hot-reload

## Prerequisites

- Node.js 20+
- Docker & Docker Compose (for PostgreSQL and Redis)
- `ncm-cli` for NetEase Cloud Music actions:
  - Install: `npm install -g @music163/ncm-cli`
  - Configure on the host: `ncm-cli configure`
  - Login on the host: `ncm-cli login`
- Git

## Quick Start

### 1. Start Database Services

From the project root, start PostgreSQL and Redis using Docker:

```bash
docker-compose up -d
```

Verify the database is running:

```bash
docker-compose ps
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment

Copy the example environment file:

```bash
cp .env.example .env
```

The default configuration works with Docker services. For production, update:

- `JWT_SECRET`: Use a strong, random secret key
- `DATABASE_URL`: Update for your production database
- `NODE_ENV`: Set to `production`

### 4. Run Database Migrations

Apply the database schema:

```bash
npm run prisma:migrate
```

This creates the application tables and sets up the schema.

### 5. Start Development Server

```bash
npm run dev
```

The API will be available at `http://localhost:3000`.

### Music CLI Boundary

FreqRadio does not call music-provider APIs directly and does not keep provider
credentials in the application database, schema, docs, or environment examples.
Provider setup belongs to the host-level `ncm-cli` configuration. The backend
only checks whether `ncm-cli` is installed/configured/logged in, then invokes
CLI commands for search, recommendation, and playback.

## API Endpoints

### Health Check

```
GET /health
```

Returns server health status.

**Response**:
```json
{
  "status": "ok",
  "timestamp": "2026-06-18T10:30:00.000Z",
  "environment": "development"
}
```

### Authentication

All authentication endpoints are prefixed with `/api/auth`.

#### Register User

```
POST /api/auth/register
Content-Type: application/json

{
  "email": "user@example.com",
  "username": "username",
  "password": "password123"
}
```

**Validations**:
- Email: Must be valid email format
- Username: 3-30 characters
- Password: Minimum 8 characters

**Response (201 Created)**:
```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "username": "username",
    "avatarUrl": null
  },
  "token": "jwt.token.here"
}
```

Sets `refreshToken` httpOnly cookie.

**Error Responses**:
- `400 Bad Request`: Validation errors
- `409 Conflict`: Email or username already exists

#### Login

```
POST /api/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "password123"
}
```

**Response (200 OK)**:
```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "username": "username",
    "avatarUrl": null
  },
  "token": "jwt.token.here"
}
```

Sets `refreshToken` httpOnly cookie.

**Error Responses**:
- `400 Bad Request`: Invalid email format
- `401 Unauthorized`: Invalid credentials

#### Get Current User (Protected)

```
GET /api/auth/me
Authorization: Bearer <jwt-token>
```

**Response (200 OK)**:
```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "username": "username",
    "avatarUrl": null
  }
}
```

**Error Responses**:
- `401 Unauthorized`: Invalid or missing token
- `404 Not Found`: User not found

#### Logout

```
POST /api/auth/logout
```

Clears the `refreshToken` cookie.

**Response (200 OK)**:
```json
{
  "message": "Logged out successfully"
}
```

### Music CLI

All music CLI endpoints are prefixed with `/api/music`.

#### CLI Status

```
GET /api/music/status
```

**Response (200 OK)**:
```json
{
  "status": {
    "installed": true,
    "configured": true,
    "loggedIn": true,
    "version": "1.2.3",
    "message": "ncm-cli is ready"
  }
}
```

When setup is incomplete, `message` tells the frontend what host command the
operator needs to run, such as `ncm-cli configure` or `ncm-cli login`.

#### CLI Capabilities

```
GET /api/music/capabilities
```

**Response (200 OK)**:
```json
{
  "capabilities": [
    { "command": "search", "available": true },
    { "command": "recommend", "available": true },
    { "command": "play", "available": true }
  ]
}
```

If setup or discovery is unavailable, the route returns `503` with an empty
`capabilities` array and a safe `message`. Raw CLI output is never returned.

### Radio DJ

All radio DJ endpoints are prefixed with `/api/radio`.
They require the existing authenticated app session. Do not send `userId` in
radio request bodies; the backend derives the user from the verified token.

#### Create Session

```
POST /api/radio/sessions
Content-Type: application/json

{
  "mode": "daily",
  "mood": "深夜"
}
```

**Response (200 OK)**:
```json
{
  "events": [
    {
      "type": "session_snapshot",
      "session": {
        "id": "session-id",
        "userId": "uuid",
        "status": "idle",
        "mode": "daily",
        "mood": "深夜",
        "quiet": false,
        "queue": [],
        "startedAt": "2026-06-19T12:00:00.000Z",
        "lastActiveAt": "2026-06-19T12:00:00.000Z"
      }
    }
  ]
}
```

`mode` is optional and defaults to `daily`. Valid values are `daily`, `request`,
and `autopilot`.

#### Get Session

```
GET /api/radio/sessions/:id
```

Returns `{ "session": { ... } }` or `404` when the session does not exist.

#### User Request

```
POST /api/radio/sessions/:id/request
Content-Type: application/json

{
  "text": "放点 Pink Floyd"
}
```

Returns `{ "events": [...] }`. Events can include `setup_required`, `dj_speak`,
`play_song`, `queue_updated`, or `error`.

#### Quick Action

```
POST /api/radio/sessions/:id/actions
Content-Type: application/json

{
  "action": "skip"
}
```

Valid actions are `random`, `skip`, `quiet`, `favorite`, `pause`, and `resume`.

#### Playback Progress

```
POST /api/radio/sessions/:id/progress
Content-Type: application/json

{
  "playing": true,
  "progress": 0.9,
  "volume": 1,
  "timestamp": 1781870400000
}
```

The backend may return events when progress reaches the next-track threshold.

#### Realtime

```
WS /api/radio/live/:sessionId
```

Client events are `user_request`, `playback_status`, `quick_action`, and `ping`.
Server events are `setup_required`, `session_snapshot`, `dj_speak`,
`play_song`, `queue_updated`, `distill_progress`, `distill_complete`, `error`,
and `pong`.

### Taste

All taste endpoints are prefixed with `/api/taste`.
They require the existing authenticated app session. Taste operations always
use the authenticated user.

#### Distill Taste

```
POST /api/taste/distill
Content-Type: application/json

{
}
```

Runs backend-owned taste distillation and returns `{ "profile": { ... } }`.
When MiMo LLM is configured, the profile includes `summarySource: "llm"`;
otherwise it includes `summarySource: "fallback"` from local statistics.

#### Get Taste Profile

```
GET /api/taste/profile
```

Returns `{ "profile": { ... } }` or `404` when no profile exists.

### Operations

#### Component Health

```
GET /api/ops/health
```

**Response (200 OK)**:
```json
{
  "status": "degraded",
  "components": {
    "database": { "ok": true },
    "redis": { "ok": true },
    "cli": { "ok": false, "message": "ncm-cli is not logged in. Run ncm-cli login on the host." },
    "pi": { "ok": true },
    "tts": { "ok": true }
  }
}
```

This route is for diagnostics. The frontend setup gate should use
`GET /api/music/status`.

## Development

### Available Scripts

```bash
# Start development server with hot-reload
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Run tests in watch mode
npm test

# Run tests once
npm run test:run

# Run tests with UI
npm run test:ui

# Generate Prisma Client
npm run prisma:generate

# Run database migrations
npm run prisma:migrate

# Open Prisma Studio (database GUI)
npm run prisma:studio

# Lint code
npm run lint

# Fix linting issues
npm run lint:fix

# Format code
npm run format

# Check code formatting
npm run format:check
```

### Testing

The project uses Vitest for unit and integration tests.

**Run all tests**:
```bash
npm test
```

**Run tests once (CI mode)**:
```bash
npm run test:run
```

**Run tests with UI**:
```bash
npm run test:ui
```

**Run integration tests**:
```bash
docker compose up -d postgres
npm run prisma:migrate
npm run test:integration
```

Integration tests require a reachable PostgreSQL database from `DATABASE_URL`.
When PostgreSQL is unavailable, the integration suites skip with an explicit
message instead of reporting application failures.

**Test Structure**:
- `tests/` - Unit tests (mocked dependencies)
- `tests/integration/` - Integration tests (real database, full flow)

Integration tests cover:
- Complete authentication flow (register → login → /me → logout)
- Radio backend smoke checks for music setup, capabilities, and operations health
- Input validation and error handling
- JWT token issuance and verification
- Cookie management

### Database Management

**Apply migrations**:
```bash
npm run prisma:migrate
```

**Reset database (destructive)**:
```bash
npx prisma migrate reset
```

**Generate Prisma Client** (after schema changes):
```bash
npm run prisma:generate
```

**Open Prisma Studio** (database GUI):
```bash
npm run prisma:studio
```

**Access PostgreSQL CLI**:
```bash
docker-compose exec postgres psql -U freqradio -d freqradio
```

### Project Structure

```
backend/
├── src/
│   ├── config/         # Configuration (environment variables)
│   ├── plugins/        # Fastify plugins (Prisma, JWT)
│   ├── routes/         # API route handlers
│   ├── services/       # Business logic (auth, ncm-cli, radio DJ)
│   ├── types/          # TypeScript type definitions
│   ├── app.ts          # Fastify app factory
│   └── server.ts       # Server entry point
├── tests/
│   ├── integration/    # Integration tests
│   └── *.test.ts       # Unit tests
├── prisma/
│   ├── schema.prisma   # Database schema
│   └── migrations/     # Migration history
├── .env.example        # Example environment variables
├── package.json        # Dependencies and scripts
├── tsconfig.json       # TypeScript configuration
└── vitest.config.ts    # Test configuration
```

### Code Style

This project uses:
- **ESLint** for code linting
- **Prettier** for code formatting
- **TypeScript** strict mode

Before committing, ensure code passes linting and formatting:

```bash
npm run lint
npm run format
```

### Authentication Flow

1. **Registration**: User submits email, username, and password
   - Password is hashed with bcrypt (10 rounds)
   - User record is created in database
   - JWT token is generated and returned
   - Refresh token is set as httpOnly cookie

2. **Login**: User submits email and password
   - Password is verified against stored hash
   - JWT token is generated and returned
   - Refresh token is set as httpOnly cookie

3. **Protected Routes**: Client sends JWT in Authorization header
   - JWT is verified using the `authenticate` hook
   - User ID is extracted from JWT payload
   - Request proceeds if token is valid

4. **Logout**: Client requests logout
   - Refresh token cookie is cleared
   - Client should discard the access token

### Environment Variables

Required:
- `DATABASE_URL`: PostgreSQL connection string
- `JWT_SECRET`: Secret key for JWT signing
- `PORT`: Server port (default: 3000)
- `NODE_ENV`: Environment (development/production)

Optional:
- `JWT_ACCESS_TOKEN_EXPIRY`: Access token expiry (default: "15m")
- `JWT_REFRESH_TOKEN_EXPIRY`: Refresh token expiry (default: "7d")
- `REDIS_URL`: Redis connection string (default: `redis://localhost:6379`)
- `DEEPSEEK_API_KEY`: Enables DeepSeek for DJ decisions and taste distillation
- `MOREAI_TTS_API_KEY`: Enables MoreAI/MiniMax text-to-audio DJ speech
- `MOREAI_TTS_API_BASE`: MoreAI TTS base URL (default: `https://api.moreai.cloud/v1`)
- `MOREAI_TTS_MODEL`: MiniMax speech model (default: `speech-2.8-hd`)
- `MOREAI_TTS_VOICE`: MiniMax voice id (default: `male-qn-qingse`)
- `MOREAI_TTS_TIMEOUT_MS`: Max DJ speech synthesis wait before falling back to text (default: `2500`)

### Security Considerations

- Passwords are hashed with bcrypt (cost factor: 10)
- JWT tokens are signed with HS256 algorithm
- Refresh tokens are stored in httpOnly cookies to prevent XSS
- CORS is enabled for development (configure for production)
- Input validation is enforced at route level
- SQL injection is prevented by Prisma parameterized queries

## Troubleshooting

### Database Connection Issues

**Error**: `Can't reach database server at localhost:5432`

**Solution**: Ensure Docker services are running:
```bash
docker-compose up -d
docker-compose ps
```

### Migration Issues

**Error**: `Migration failed`

**Solution**: Reset the database and re-run migrations:
```bash
npx prisma migrate reset
npm run prisma:migrate
```

### Port Already in Use

**Error**: `Port 3000 is already in use`

**Solution**: Kill the process using port 3000 or change the PORT in `.env`:
```bash
lsof -ti:3000 | xargs kill
```

### JWT Verification Fails

**Error**: `Invalid or missing token`

**Solution**: Ensure:
1. Token is sent in `Authorization: Bearer <token>` header
2. `JWT_SECRET` matches between token generation and verification
3. Token has not expired

## Production Deployment

1. Set environment variables:
   ```bash
   NODE_ENV=production
   DATABASE_URL=<production-database-url>
   JWT_SECRET=<strong-random-secret>
   ```

2. Build the application:
   ```bash
   npm run build
   ```

3. Run database migrations:
   ```bash
   npm run prisma:migrate
   ```

4. Start the server:
   ```bash
   npm start
   ```

5. Configure reverse proxy (nginx/caddy) for:
   - HTTPS termination
   - Rate limiting
   - CORS origin restrictions

## Contributing

1. Create a feature branch: `git checkout -b feat/feature-name`
2. Make changes and write tests
3. Ensure tests pass: `npm run test:run`
4. Lint and format: `npm run lint && npm run format`
5. Commit with conventional commits format
6. Push and create a pull request

## License

ISC
