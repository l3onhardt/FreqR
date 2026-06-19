# FreqRadio Production Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the production-leaning backend for FreqRadio: host `ncm-cli` integration, NetEase skill semantics, DJ orchestration, persistent radio sessions, realtime protocol, taste distillation, TTS/context fallback, scheduling, operations health, and frontend handoff contracts.

**Architecture:** Keep the backend-only boundary. Use a layered design: CLI adapter → music skill layer → DJ brain/orchestrator → radio session manager → HTTP/WebSocket gateway. Keep Pi and TTS behind ports with deterministic fallbacks so local development and tests do not depend on external providers.

**Tech Stack:** Node.js 20+, TypeScript strict mode, Fastify 5.x, Prisma 7.x, PostgreSQL 16, Redis 7, Vitest, host-installed `@music163/ncm-cli`, `@fastify/websocket`, `ioredis`.

## Global Constraints

- Do not create or modify frontend files.
- Do not call NetEase Cloud Music APIs directly.
- Do not store NetEase App ID, Private Key, QR login cookie, or user NetEase cookie in the application database.
- Keep `ncm-cli` as the only NetEase execution path.
- Keep all routes under `/api` except existing `/health`.
- Use TypeScript strict mode.
- Use TDD: every production behavior starts with a failing test.
- Preserve existing authentication behavior unless a task explicitly changes a route contract.
- Every task ends with `npm run test:run`, `npm run build`, and `npm run lint`, except tasks that explicitly run a narrower command and are covered again by Task 10 final verification.
- Commit after each task.

---

## File Structure Map

Create or modify these backend files:

- `backend/package.json` and `backend/package-lock.json`: add `@fastify/websocket` and `ioredis`.
- `backend/prisma/schema.prisma`: add production radio tables and remove legacy `NeteaseAuth` storage.
- `backend/prisma/migrations/*/migration.sql`: generated migration for radio tables.
- `backend/src/types/music.ts`: shared `Track`, `Playlist`, `PlaybackState`, `CliCapability`, and setup types.
- `backend/src/types/radio.ts`: shared radio session, queue, event, action, and realtime event types.
- `backend/src/types/dj.ts`: DJ brain input/output types.
- `backend/src/types/context.ts`: weather, time, and TTS result types.
- `backend/src/services/ncm-cli.service.ts`: harden existing adapter into the single CLI boundary.
- `backend/src/services/music-skill.service.ts`: semantic NetEase skill layer.
- `backend/src/services/dj-brain.service.ts`: Pi port plus fallback DJ brain.
- `backend/src/services/radio-session.service.ts`: persistent radio session and queue runtime.
- `backend/src/services/context.service.ts`: time and weather context.
- `backend/src/services/tts.service.ts`: optional TTS with text-only fallback.
- `backend/src/services/taste.service.ts`: taste distillation job.
- `backend/src/services/scheduler.service.ts`: in-process scheduler with Redis lock port.
- `backend/src/services/ops-health.service.ts`: health aggregation.
- `backend/src/repositories/radio.repository.ts`: Prisma persistence for sessions, queue, events, failed tracks, preferences.
- `backend/src/repositories/taste.repository.ts`: persistence for taste profile updates.
- `backend/src/routes/music.ts`: expand music status and capabilities routes.
- `backend/src/routes/radio.ts`: replace one-shot `/start` with session routes.
- `backend/src/routes/taste.ts`: taste profile and distillation routes.
- `backend/src/routes/ops.ts`: health route.
- `backend/src/realtime/radio.gateway.ts`: WebSocket protocol.
- `backend/src/plugins/websocket.ts`: Fastify websocket registration.
- `backend/src/plugins/redis.ts`: Redis client plugin with graceful fallback.
- `backend/src/app.ts`: register new plugins and routes.
- `backend/README.md`: backend setup and contracts.
- `docs/frontend-handoff/freqradio-backend-contract.md`: handoff document for Claude.

Tests:

- `backend/tests/ncm-cli.service.test.ts`
- `backend/tests/music-skill.service.test.ts`
- `backend/tests/dj-brain.service.test.ts`
- `backend/tests/radio-session.service.test.ts`
- `backend/tests/radio-repository.test.ts`
- `backend/tests/radio-routes.test.ts`
- `backend/tests/realtime-radio.gateway.test.ts`
- `backend/tests/context.service.test.ts`
- `backend/tests/tts.service.test.ts`
- `backend/tests/taste.service.test.ts`
- `backend/tests/scheduler.service.test.ts`
- `backend/tests/ops-health.service.test.ts`
- `backend/tests/integration/radio.integration.test.ts`

---

### Task 1: Correct Contracts, Dependencies, and Shared Types

**Files:**
- Modify: `backend/package.json`
- Modify: `backend/package-lock.json`
- Create: `backend/src/types/music.ts`
- Create: `backend/src/types/radio.ts`
- Create: `backend/src/types/dj.ts`
- Create: `backend/src/types/context.ts`
- Modify: `docs/superpowers/specs/2026-06-18-freqradio-ai-dj-design.md`
- Test: `backend/tests/contract-types.test.ts`

**Interfaces:**
- Produces: `Track`, `Playlist`, `PlaybackState`, `NcmCliStatus`, `CliCapability` from `src/types/music.ts`.
- Produces: `RadioSessionSnapshot`, `RadioEvent`, `ClientRadioEvent`, `ServerRadioEvent`, `RadioAction` from `src/types/radio.ts`.
- Produces: `DjBrain`, `DjDecisionInput`, `DjDecision` from `src/types/dj.ts`.
- Produces: `ContextSnapshot`, `TtsResult` from `src/types/context.ts`.

- [ ] **Step 1: Install backend-only runtime dependencies**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm install @fastify/websocket ioredis
```

Expected: `package.json` and `package-lock.json` include both dependencies.

- [ ] **Step 2: Write the failing contract type test**

Create `backend/tests/contract-types.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import type { Track } from '../src/types/music.js';
import type { ServerRadioEvent } from '../src/types/radio.js';
import type { DjBrain, DjDecisionInput } from '../src/types/dj.js';

describe('backend contract types', () => {
  it('keeps track ids separated for CLI playback and public links', () => {
    const track: Track = {
      title: 'Time',
      artist: 'Pink Floyd',
      encryptedId: 'encrypted-time',
      originalId: '1002',
      playable: true,
      source: 'search',
      url: 'https://music.163.com/#/song?id=1002',
    };

    expect(track.encryptedId).toBe('encrypted-time');
    expect(track.originalId).toBe('1002');
  });

  it('supports setup-required realtime events without raw CLI output', () => {
    const event: ServerRadioEvent = {
      type: 'setup_required',
      reason: 'cli_missing',
      message: 'ncm-cli is not installed',
    };

    expect(event.type).toBe('setup_required');
  });

  it('defines the DJ brain port used by Pi and fallback implementations', async () => {
    const brain: DjBrain = {
      async decideNext(input: DjDecisionInput) {
        return {
          kind: 'play_track',
          djText: `Playing ${input.requestText}`,
          searchQuery: input.requestText ?? 'daily recommendation',
          quiet: false,
        };
      },
    };

    await expect(
      brain.decideNext({
        userId: 'user-1',
        requestText: '放点 Pink Floyd',
        context: { localTime: '23:00', timeOfDay: 'night' },
        recentTracks: [],
      })
    ).resolves.toMatchObject({ kind: 'play_track' });
  });
});
```

- [ ] **Step 3: Run the contract test to verify it fails**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/contract-types.test.ts
```

Expected: FAIL because `src/types/music.ts`, `src/types/radio.ts`, `src/types/dj.ts`, and `src/types/context.ts` do not exist.

- [ ] **Step 4: Create shared music types**

Create `backend/src/types/music.ts`:
```ts
export type TrackSource = 'search' | 'daily' | 'playlist' | 'liked' | 'fallback';

export interface Track {
  title: string;
  artist: string;
  album?: string;
  encryptedId: string;
  originalId: string;
  playable: boolean;
  source: TrackSource;
  durationMs?: number;
  coverUrl?: string;
  url: string;
}

export interface Playlist {
  name: string;
  originalId: string;
  encryptedId?: string;
  trackCount?: number;
  coverUrl?: string;
  url: string;
}

export interface PlaybackState {
  playing: boolean;
  currentTrack?: Track;
  progress: number;
  volume?: number;
}

export interface NcmCliStatus {
  installed: boolean;
  configured: boolean;
  loggedIn: boolean;
  version?: string;
  message: string;
}

export interface CliCapability {
  command: string;
  available: boolean;
  help?: string;
}
```

- [ ] **Step 5: Create shared radio types**

Create `backend/src/types/radio.ts`:
```ts
import type { Track } from './music.js';

export type RadioSessionStatus = 'idle' | 'playing' | 'paused' | 'setup_required' | 'ended';
export type RadioMode = 'daily' | 'request' | 'autopilot';
export type RadioAction = 'random' | 'skip' | 'quiet' | 'favorite' | 'pause' | 'resume';

export interface RadioSessionSnapshot {
  id: string;
  userId: string;
  status: RadioSessionStatus;
  mode: RadioMode;
  mood?: string;
  quiet: boolean;
  currentTrack?: Track;
  queue: Track[];
  startedAt: string;
  lastActiveAt: string;
}

export type RadioEvent =
  | { type: 'setup_required'; reason: 'cli_missing' | 'cli_unconfigured' | 'cli_logged_out'; message: string }
  | { type: 'session_snapshot'; session: RadioSessionSnapshot }
  | { type: 'dj_speak'; text: string; audioUrl?: string; durationSeconds?: number }
  | { type: 'play_song'; track: Track; queue: Track[] }
  | { type: 'queue_updated'; queue: Track[] }
  | { type: 'distill_progress'; progress: number; message: string }
  | { type: 'distill_complete'; profile: unknown }
  | { type: 'error'; code: string; message: string; recoverable: boolean }
  | { type: 'pong'; timestamp: number };

export type ServerRadioEvent = RadioEvent;

export type ClientRadioEvent =
  | { type: 'user_request'; text: string; timestamp: number }
  | { type: 'playback_status'; playing: boolean; progress: number; currentTrackId?: string; volume: number; timestamp: number }
  | { type: 'quick_action'; action: RadioAction; timestamp: number }
  | { type: 'ping'; timestamp: number };
```

- [ ] **Step 6: Create DJ and context types**

Create `backend/src/types/dj.ts`:
```ts
import type { ContextSnapshot } from './context.js';
import type { Track } from './music.js';
import type { RadioAction } from './radio.js';

export interface DjDecisionInput {
  userId: string;
  requestText?: string;
  action?: RadioAction;
  context: ContextSnapshot;
  tasteProfile?: unknown;
  currentTrack?: Track;
  recentTracks: Track[];
}

export type DjDecision =
  | { kind: 'play_track'; djText: string; searchQuery: string; quiet: boolean }
  | { kind: 'control'; action: RadioAction; djText: string; quiet: boolean }
  | { kind: 'stay_idle'; djText: string; quiet: boolean };

export interface DjBrain {
  decideNext(input: DjDecisionInput): Promise<DjDecision>;
}
```

Create `backend/src/types/context.ts`:
```ts
export interface ContextSnapshot {
  localTime: string;
  timeOfDay: 'morning' | 'day' | 'evening' | 'night';
  weather?: {
    summary: string;
    temperatureC?: number;
  };
}

export interface TtsResult {
  text: string;
  audioUrl?: string;
  durationSeconds?: number;
  mode: 'audio' | 'text_only';
}
```

- [ ] **Step 7: Correct old design-document route references**

Modify `docs/superpowers/specs/2026-06-18-freqradio-ai-dj-design.md` so the technology stack and workflow no longer describe `NeteaseCloudMusicApi`, QR login, cookie storage, or a `netease-api` service as the target architecture. Replace those references with `ncm-cli`, NetEase skills, setup status, and host-level CLI login.

- [ ] **Step 8: Run tests and type checks**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/contract-types.test.ts
npm run build
npm run lint
```

Expected: all commands pass.

- [ ] **Step 9: Commit**

Run:
```bash
cd /Users/piggy/github/FreqRadio
git add backend/package.json backend/package-lock.json backend/src/types docs/superpowers/specs/2026-06-18-freqradio-ai-dj-design.md backend/tests/contract-types.test.ts
git commit -m "feat: define backend radio contracts"
```

---

### Task 2: Add Production Radio Data Model and Repositories

**Files:**
- Modify: `backend/prisma/schema.prisma`
- Create: `backend/src/repositories/radio.repository.ts`
- Create: `backend/tests/radio-repository.test.ts`

**Interfaces:**
- Consumes: `Track` from `src/types/music.ts`.
- Consumes: `RadioSessionSnapshot`, `RadioMode`, `RadioAction` from `src/types/radio.ts`.
- Produces: `RadioRepository` with methods `createSession`, `getSessionSnapshot`, `appendEvent`, `replaceQueue`, `recordFailedTrack`, `recordPlayHistory`, `endSession`.

- [ ] **Step 1: Write failing repository tests**

Create `backend/tests/radio-repository.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest';
import { RadioRepository } from '../src/repositories/radio.repository.js';
import type { Track } from '../src/types/music.js';

const track: Track = {
  title: 'Time',
  artist: 'Pink Floyd',
  encryptedId: 'encrypted-time',
  originalId: '1002',
  playable: true,
  source: 'search',
  url: 'https://music.163.com/#/song?id=1002',
};

describe('RadioRepository', () => {
  it('creates a session and returns a frontend snapshot', async () => {
    const prisma = {
      radioSession: {
        create: vi.fn(async () => ({
          id: 'session-1',
          userId: 'user-1',
          status: 'idle',
          mode: 'daily',
          mood: 'night',
          quiet: false,
          currentTrack: null,
          startedAt: new Date('2026-06-19T00:00:00.000Z'),
          lastActiveAt: new Date('2026-06-19T00:00:00.000Z'),
          queueItems: [],
        })),
      },
    };

    const repo = new RadioRepository(prisma as any);
    const snapshot = await repo.createSession({ userId: 'user-1', mode: 'daily', mood: 'night' });

    expect(snapshot).toMatchObject({
      id: 'session-1',
      userId: 'user-1',
      status: 'idle',
      mode: 'daily',
      mood: 'night',
      quiet: false,
      queue: [],
    });
  });

  it('persists queue replacement with positions', async () => {
    const prisma = {
      $transaction: vi.fn(async (calls: unknown[]) => calls),
      playQueueItem: {
        deleteMany: vi.fn(),
        createMany: vi.fn(),
      },
    };

    const repo = new RadioRepository(prisma as any);
    await repo.replaceQueue('session-1', [track]);

    expect(prisma.playQueueItem.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: 'session-1' },
    });
    expect(prisma.playQueueItem.createMany).toHaveBeenCalledWith({
      data: [
        {
          sessionId: 'session-1',
          position: 0,
          status: 'queued',
          reason: 'search',
          track,
        },
      ],
    });
  });

  it('records failed tracks with retry time', async () => {
    const prisma = {
      failedTrack: {
        upsert: vi.fn(async () => ({})),
      },
    };

    const repo = new RadioRepository(prisma as any);
    await repo.recordFailedTrack(track, 'not_playable');

    expect(prisma.failedTrack.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { originalId: '1002' },
        update: expect.objectContaining({ reason: 'not_playable' }),
      })
    );
  });

  it('records play history for the owning session user', async () => {
    const prisma = {
      radioSession: {
        findUnique: vi.fn(async () => ({ userId: 'user-1' })),
      },
      playHistory: {
        create: vi.fn(async () => ({})),
      },
    };

    const repo = new RadioRepository(prisma as any);
    await repo.recordPlayHistory(track, 'session-1', { mood: 'night' });

    expect(prisma.radioSession.findUnique).toHaveBeenCalledWith({
      where: { id: 'session-1' },
      select: { userId: true },
    });
    expect(prisma.playHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-1',
        sessionId: 'session-1',
        songId: '1002',
        songName: 'Time',
        artist: 'Pink Floyd',
        album: null,
        context: { mood: 'night' },
      }),
    });
  });
});
```

- [ ] **Step 2: Run repository tests to verify failure**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/radio-repository.test.ts
```

Expected: FAIL because `RadioRepository` does not exist.

- [ ] **Step 3: Extend Prisma schema**

Modify `backend/prisma/schema.prisma` by removing the legacy `User.neteaseAuth` relation and `NeteaseAuth` model, then adding these models and relations. The generated migration must drop the existing `netease_auth` table because NetEase auth now lives only in the host-level `ncm-cli` setup, not the app database.

```prisma
model RadioSession {
  id             String    @id @default(uuid())
  userId         String    @map("user_id")
  status         String
  mode           String
  mood           String?
  quiet          Boolean   @default(false)
  currentTrack   Json?     @map("current_track")
  startedAt      DateTime  @default(now()) @map("started_at")
  endedAt        DateTime? @map("ended_at")
  lastActiveAt   DateTime  @default(now()) @map("last_active_at")

  user           User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  queueItems     PlayQueueItem[]
  events         RadioEvent[]

  @@index([userId, lastActiveAt])
  @@map("radio_sessions")
}

model PlayQueueItem {
  id        String       @id @default(uuid())
  sessionId String       @map("session_id")
  position  Int
  status    String
  reason    String?
  track     Json
  createdAt DateTime     @default(now()) @map("created_at")

  session   RadioSession @relation(fields: [sessionId], references: [id], onDelete: Cascade)

  @@unique([sessionId, position])
  @@map("play_queue")
}

model RadioEvent {
  id         String       @id @default(uuid())
  sessionId  String       @map("session_id")
  type       String
  payload    Json
  replayable Boolean      @default(true)
  createdAt  DateTime     @default(now()) @map("created_at")

  session    RadioSession @relation(fields: [sessionId], references: [id], onDelete: Cascade)

  @@index([sessionId, createdAt])
  @@map("radio_events")
}

model FailedTrack {
  originalId  String    @id @map("original_id")
  encryptedId String?   @map("encrypted_id")
  title       String?
  artist      String?
  reason      String
  failedAt    DateTime  @default(now()) @map("failed_at")
  retryAfter  DateTime? @map("retry_after")

  @@map("failed_tracks")
}

model UserPreference {
  id                String   @id @default(uuid())
  userId            String   @unique @map("user_id")
  quiet             Boolean  @default(false)
  preferredDjStyle  String?  @map("preferred_dj_style")
  preferredLanguage String?  @map("preferred_language")
  explicitDislikes  Json?    @map("explicit_dislikes")
  updatedAt         DateTime @updatedAt @map("updated_at")

  user              User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("user_preferences")
}
```

Replace the existing `PlayHistory` model with this richer version:
```prisma
model PlayHistory {
  id            String   @id @default(uuid())
  userId        String   @map("user_id")
  sessionId     String?  @map("session_id")
  songId        String   @map("song_id")
  originalId    String?  @map("original_id")
  encryptedId   String?  @map("encrypted_id")
  songName      String   @map("song_name")
  artist        String
  album         String?
  source        String?
  userRequested Boolean  @default(false) @map("user_requested")
  failureReason String?  @map("failure_reason")
  playedAt      DateTime @map("played_at")
  context       Json?

  user          User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, playedAt])
  @@index([sessionId, playedAt])
  @@map("play_history")
}
```

Add these relation fields to the existing `User` model:
```prisma
radioSessions RadioSession[]
preference    UserPreference?
```

- [ ] **Step 4: Generate migration and Prisma client**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run prisma:migrate -- --name production_radio_backend
npm run prisma:generate
```

Expected: a new migration directory is created and Prisma client generation passes.

- [ ] **Step 5: Implement repository**

Create `backend/src/repositories/radio.repository.ts`:
```ts
import type { PrismaClient } from '@prisma/client';
import type { Track } from '../types/music.js';
import type { RadioMode, RadioSessionSnapshot, ServerRadioEvent } from '../types/radio.js';

interface CreateSessionInput {
  userId: string;
  mode: RadioMode;
  mood?: string;
}

export class RadioRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createSession(input: CreateSessionInput): Promise<RadioSessionSnapshot> {
    const session = await this.prisma.radioSession.create({
      data: {
        userId: input.userId,
        status: 'idle',
        mode: input.mode,
        mood: input.mood,
      },
      include: { queueItems: { orderBy: { position: 'asc' } } },
    });

    return toSnapshot(session);
  }

  async getSessionSnapshot(sessionId: string): Promise<RadioSessionSnapshot | null> {
    const session = await this.prisma.radioSession.findUnique({
      where: { id: sessionId },
      include: { queueItems: { orderBy: { position: 'asc' } } },
    });

    return session ? toSnapshot(session) : null;
  }

  async replaceQueue(sessionId: string, tracks: Track[]): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.playQueueItem.deleteMany({ where: { sessionId } }),
      this.prisma.playQueueItem.createMany({
        data: tracks.map((track, position) => ({
          sessionId,
          position,
          status: 'queued',
          reason: track.source,
          track,
        })),
      }),
    ]);
  }

  async appendEvent(sessionId: string, event: ServerRadioEvent, replayable = true): Promise<void> {
    await this.prisma.radioEvent.create({
      data: {
        sessionId,
        type: event.type,
        payload: event,
        replayable,
      },
    });
  }

  async recordFailedTrack(track: Track, reason: string): Promise<void> {
    const retryAfter = new Date(Date.now() + 30 * 60 * 1000);
    await this.prisma.failedTrack.upsert({
      where: { originalId: track.originalId },
      create: {
        originalId: track.originalId,
        encryptedId: track.encryptedId,
        title: track.title,
        artist: track.artist,
        reason,
        retryAfter,
      },
      update: {
        encryptedId: track.encryptedId,
        title: track.title,
        artist: track.artist,
        reason,
        failedAt: new Date(),
        retryAfter,
      },
    });
  }

  async recordPlayHistory(
    track: Track,
    sessionId: string,
    context: Record<string, unknown> = {}
  ): Promise<void> {
    const session = await this.prisma.radioSession.findUnique({
      where: { id: sessionId },
      select: { userId: true },
    });
    if (!session) {
      throw new Error(`Radio session not found: ${sessionId}`);
    }

    await this.prisma.playHistory.create({
      data: {
        userId: session.userId,
        sessionId,
        songId: track.originalId,
        originalId: track.originalId,
        encryptedId: track.encryptedId,
        songName: track.title,
        artist: track.artist,
        album: track.album ?? null,
        playedAt: new Date(),
        source: track.source,
        userRequested: track.source === 'search',
        context,
      },
    });
  }

  async endSession(sessionId: string): Promise<void> {
    await this.prisma.radioSession.update({
      where: { id: sessionId },
      data: {
        status: 'ended',
        endedAt: new Date(),
      },
    });
  }
}

function toSnapshot(session: any): RadioSessionSnapshot {
  return {
    id: session.id,
    userId: session.userId,
    status: session.status,
    mode: session.mode,
    mood: session.mood ?? undefined,
    quiet: session.quiet,
    currentTrack: session.currentTrack ?? undefined,
    queue: session.queueItems.map((item: any) => item.track),
    startedAt: session.startedAt.toISOString(),
    lastActiveAt: session.lastActiveAt.toISOString(),
  };
}
```

- [ ] **Step 6: Run repository tests and full verification**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/radio-repository.test.ts
npm run test:run
npm run build
npm run lint
```

Expected: all commands pass.

- [ ] **Step 7: Commit**

Run:
```bash
cd /Users/piggy/github/FreqRadio
git add backend/prisma backend/src/repositories/radio.repository.ts backend/tests/radio-repository.test.ts
git commit -m "feat: add radio persistence model"
```

---

### Task 3: Harden the Ncm CLI Adapter

**Files:**
- Modify: `backend/src/services/ncm-cli.service.ts`
- Modify: `backend/tests/ncm-cli.service.test.ts`

**Interfaces:**
- Consumes: `Track`, `Playlist`, `PlaybackState`, `NcmCliStatus`, `CliCapability` from `src/types/music.ts`.
- Produces: `NcmCliService.getCapabilities(): Promise<CliCapability[]>`.
- Produces: `NcmCliService.getPlaybackState(): Promise<PlaybackState>`.
- Produces: `NcmCliService.addToQueue(track: Pick<Track, 'encryptedId' | 'originalId'>): Promise<void>`.
- Produces: typed errors `NcmCliSetupError`, `NcmCliQuotaError`, `NcmCliCommandError`.

- [ ] **Step 1: Add failing tests for capabilities, queue, state, and quota errors**

Append to `backend/tests/ncm-cli.service.test.ts`:
```ts
it('discovers command capabilities without exposing raw CLI output to callers', async () => {
  const runner = vi.fn<CommandRunner>(async (_command, args) => {
    if (args.join(' ') === 'commands') {
      return { stdout: 'search\nrecommend\nplay\nqueue\nstate\n', stderr: '', exitCode: 0 };
    }
    throw new Error(`unexpected args ${args.join(' ')}`);
  });

  const service = new NcmCliService({ runner });

  await expect(service.getCapabilities()).resolves.toEqual([
    { command: 'search', available: true },
    { command: 'recommend', available: true },
    { command: 'play', available: true },
    { command: 'queue', available: true },
    { command: 'state', available: true },
  ]);
});

it('adds a track to the ncm-cli queue with encrypted id', async () => {
  const runner = vi.fn<CommandRunner>(async () => ({ stdout: 'ok', stderr: '', exitCode: 0 }));
  const service = new NcmCliService({ runner });

  await service.addToQueue({ encryptedId: 'encrypted-time', originalId: '1002' });

  expect(runner).toHaveBeenCalledWith('ncm-cli', ['queue', 'add', '--encrypted-id', 'encrypted-time']);
});

it('parses playback state from JSON output', async () => {
  const runner = vi.fn<CommandRunner>(async () => ({
    stdout: JSON.stringify({ playing: true, progress: 0.42, volume: 80 }),
    stderr: '',
    exitCode: 0,
  }));
  const service = new NcmCliService({ runner });

  await expect(service.getPlaybackState()).resolves.toEqual({
    playing: true,
    progress: 0.42,
    volume: 80,
  });
});

it('throws quota errors without retrying command chains', async () => {
  const runner = vi.fn<CommandRunner>(async () => ({
    stdout: '',
    stderr: '请求总量超限',
    exitCode: 1,
  }));
  const service = new NcmCliService({ runner });

  await expect(service.searchSongs('xxx', '搜索xxx')).rejects.toMatchObject({
    name: 'NcmCliQuotaError',
  });
});
```

- [ ] **Step 2: Run adapter tests to verify failure**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/ncm-cli.service.test.ts
```

Expected: FAIL because new methods and error classes are missing.

- [ ] **Step 3: Refactor adapter to shared types and typed errors**

Modify `backend/src/services/ncm-cli.service.ts`:
```ts
import type { CliCapability, NcmCliStatus, PlaybackState, Track } from '../types/music.js';

export class NcmCliSetupError extends Error {
  constructor(message: string, readonly reason: 'cli_missing' | 'cli_unconfigured' | 'cli_logged_out') {
    super(message);
    this.name = 'NcmCliSetupError';
  }
}

export class NcmCliQuotaError extends Error {
  constructor(message = 'ncm-cli quota exceeded') {
    super(message);
    this.name = 'NcmCliQuotaError';
  }
}

export class NcmCliCommandError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NcmCliCommandError';
  }
}
```

Keep the existing `CommandRunner` injection.

- [ ] **Step 4: Add capability and playback methods**

Add these methods to `NcmCliService`:
```ts
async getCapabilities(): Promise<CliCapability[]> {
  const result = await this.runChecked(['commands']);
  return result.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((command) => ({ command, available: true }));
}

async addToQueue(track: Pick<Track, 'encryptedId' | 'originalId'>): Promise<void> {
  await this.runChecked(['queue', 'add', '--encrypted-id', track.encryptedId]);
}

async getPlaybackState(): Promise<PlaybackState> {
  const result = await this.runChecked(['state']);
  const parsed = parseJsonObject(result.stdout);
  if (!parsed || typeof parsed !== 'object') {
    return { playing: false, progress: 0 };
  }

  const state = parsed as Record<string, unknown>;
  return {
    playing: state.playing === true,
    progress: typeof state.progress === 'number' ? state.progress : 0,
    volume: typeof state.volume === 'number' ? state.volume : undefined,
  };
}
```

- [ ] **Step 5: Add quota detection**

Modify `runChecked` so quota messages throw `NcmCliQuotaError`:
```ts
if (/请求总量超限|quota/i.test(output)) {
  throw new NcmCliQuotaError(output.trim() || undefined);
}
```

- [ ] **Step 6: Run tests and verification**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/ncm-cli.service.test.ts
npm run test:run
npm run build
npm run lint
```

Expected: all commands pass.

- [ ] **Step 7: Commit**

Run:
```bash
cd /Users/piggy/github/FreqRadio
git add backend/src/services/ncm-cli.service.ts backend/tests/ncm-cli.service.test.ts
git commit -m "feat: harden ncm cli adapter"
```

---

### Task 4: Add Music Skill Layer

**Files:**
- Create: `backend/src/services/music-skill.service.ts`
- Create: `backend/tests/music-skill.service.test.ts`

**Interfaces:**
- Consumes: `NcmCliService` methods `getStatus`, `searchSongs`, `getDailyRecommendations`, `addToQueue`, `playSong`, `getPlaybackState`.
- Produces: `MusicSkillService` with `ensureReady`, `searchPlayable`, `getDailyQueue`, `playTrack`, `fallbackForFailedTrack`, `getPlaybackState`.

- [ ] **Step 1: Write failing skill-layer tests**

Create `backend/tests/music-skill.service.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest';
import { MusicSkillService } from '../src/services/music-skill.service.js';
import type { Track } from '../src/types/music.js';

const playable: Track = {
  title: 'Time',
  artist: 'Pink Floyd',
  encryptedId: 'encrypted-time',
  originalId: '1002',
  playable: true,
  source: 'search',
  url: 'https://music.163.com/#/song?id=1002',
};

const blocked: Track = {
  ...playable,
  title: 'Blocked',
  originalId: '9999',
  playable: false,
};

describe('MusicSkillService', () => {
  it('returns setup-required status before music operations', async () => {
    const cli = {
      getStatus: vi.fn(async () => ({ installed: false, configured: false, loggedIn: false, message: 'missing' })),
    };

    const service = new MusicSkillService(cli as any);

    await expect(service.ensureReady()).resolves.toEqual({
      ready: false,
      reason: 'cli_missing',
      message: 'missing',
    });
  });

  it('filters search results to playable tracks and removes failed tracks', async () => {
    const cli = {
      searchSongs: vi.fn(async () => [blocked, playable]),
    };
    const failed = { isSuppressed: vi.fn((track: Track) => track.originalId === '9999') };
    const service = new MusicSkillService(cli as any, { failedTrackStore: failed as any });

    await expect(service.searchPlayable('Pink Floyd', '用户点歌：Pink Floyd')).resolves.toEqual([playable]);
  });

  it('falls back by artist when a selected track fails', async () => {
    const cli = {
      searchSongs: vi.fn(async () => [playable]),
    };
    const service = new MusicSkillService(cli as any);

    await expect(service.fallbackForFailedTrack({ ...playable, title: 'Bad' })).resolves.toEqual(playable);
    expect(cli.searchSongs).toHaveBeenCalledWith('Pink Floyd', '替换不可播放歌曲：Bad');
  });
});
```

- [ ] **Step 2: Run skill tests to verify failure**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/music-skill.service.test.ts
```

Expected: FAIL because `MusicSkillService` does not exist.

- [ ] **Step 3: Implement skill layer**

Create `backend/src/services/music-skill.service.ts`:
```ts
import type { PlaybackState, Track } from '../types/music.js';

interface CliPort {
  getStatus(): Promise<{ installed: boolean; configured: boolean; loggedIn: boolean; message: string }>;
  searchSongs(keyword: string, userInput: string): Promise<Track[]>;
  getDailyRecommendations?(limit?: number): Promise<Track[]>;
  playSong?(track: Pick<Track, 'encryptedId' | 'originalId'>): Promise<void>;
  addToQueue?(track: Pick<Track, 'encryptedId' | 'originalId'>): Promise<void>;
  getPlaybackState?(): Promise<PlaybackState>;
}

interface FailedTrackStore {
  isSuppressed(track: Track): boolean | Promise<boolean>;
}

export class MusicSkillService {
  constructor(
    private readonly cli: CliPort,
    private readonly options: { failedTrackStore?: FailedTrackStore } = {}
  ) {}

  async ensureReady() {
    const status = await this.cli.getStatus();
    if (!status.installed) return { ready: false, reason: 'cli_missing' as const, message: status.message };
    if (!status.configured) return { ready: false, reason: 'cli_unconfigured' as const, message: status.message };
    if (!status.loggedIn) return { ready: false, reason: 'cli_logged_out' as const, message: status.message };
    return { ready: true as const, message: status.message };
  }

  async searchPlayable(keyword: string, userInput: string): Promise<Track[]> {
    const tracks = await this.cli.searchSongs(keyword, userInput);
    return this.filterPlayable(tracks);
  }

  async getDailyQueue(limit = 10): Promise<Track[]> {
    const tracks = this.cli.getDailyRecommendations ? await this.cli.getDailyRecommendations(limit) : [];
    return this.filterPlayable(tracks);
  }

  async playTrack(track: Track): Promise<void> {
    if (!this.cli.playSong) return;
    await this.cli.playSong(track);
  }

  async addToQueue(track: Track): Promise<void> {
    if (!this.cli.addToQueue) return;
    await this.cli.addToQueue(track);
  }

  async getPlaybackState(): Promise<PlaybackState> {
    return this.cli.getPlaybackState ? this.cli.getPlaybackState() : { playing: false, progress: 0 };
  }

  async fallbackForFailedTrack(track: Track): Promise<Track | null> {
    const candidates = await this.searchPlayable(track.artist, `替换不可播放歌曲：${track.title}`);
    return candidates[0] ?? null;
  }

  private async filterPlayable(tracks: Track[]): Promise<Track[]> {
    const result: Track[] = [];
    for (const track of tracks) {
      const suppressed = this.options.failedTrackStore
        ? await this.options.failedTrackStore.isSuppressed(track)
        : false;
      if (track.playable && !suppressed) result.push(track);
    }
    return result;
  }
}
```

- [ ] **Step 4: Run tests and verification**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/music-skill.service.test.ts
npm run test:run
npm run build
npm run lint
```

Expected: all commands pass.

- [ ] **Step 5: Commit**

Run:
```bash
cd /Users/piggy/github/FreqRadio
git add backend/src/services/music-skill.service.ts backend/tests/music-skill.service.test.ts
git commit -m "feat: add netease music skill layer"
```

---

### Task 5: Add DJ Brain Port and Fallback DJ

**Files:**
- Create: `backend/src/services/dj-brain.service.ts`
- Create: `backend/tests/dj-brain.service.test.ts`

**Interfaces:**
- Consumes: `DjBrain`, `DjDecisionInput`, `DjDecision` from `src/types/dj.ts`.
- Produces: `FallbackDjBrain`.
- Produces: `PiDjBrain` shell that returns fallback-style unavailable errors until real Pi configuration is present.

- [ ] **Step 1: Write failing DJ brain tests**

Create `backend/tests/dj-brain.service.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { FallbackDjBrain } from '../src/services/dj-brain.service.js';

describe('FallbackDjBrain', () => {
  it('turns user text into a playable search decision', async () => {
    const brain = new FallbackDjBrain();

    await expect(
      brain.decideNext({
        userId: 'user-1',
        requestText: '放点 Pink Floyd',
        context: { localTime: '23:00', timeOfDay: 'night' },
        recentTracks: [],
      })
    ).resolves.toEqual({
      kind: 'play_track',
      searchQuery: '放点 Pink Floyd',
      djText: '收到，我按「放点 Pink Floyd」这个方向来接一首。',
      quiet: false,
    });
  });

  it('handles quick skip as a control decision', async () => {
    const brain = new FallbackDjBrain();

    await expect(
      brain.decideNext({
        userId: 'user-1',
        action: 'skip',
        context: { localTime: '10:00', timeOfDay: 'morning' },
        recentTracks: [],
      })
    ).resolves.toMatchObject({
      kind: 'control',
      action: 'skip',
      quiet: false,
    });
  });

  it('uses time of day for autopilot daily recommendations', async () => {
    const brain = new FallbackDjBrain();

    await expect(
      brain.decideNext({
        userId: 'user-1',
        context: { localTime: '08:00', timeOfDay: 'morning' },
        recentTracks: [],
      })
    ).resolves.toMatchObject({
      kind: 'play_track',
      searchQuery: 'morning daily recommendation',
    });
  });
});
```

- [ ] **Step 2: Run DJ tests to verify failure**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/dj-brain.service.test.ts
```

Expected: FAIL because `dj-brain.service.ts` does not exist.

- [ ] **Step 3: Implement fallback brain**

Create `backend/src/services/dj-brain.service.ts`:
```ts
import type { DjBrain, DjDecision, DjDecisionInput } from '../types/dj.js';

export class FallbackDjBrain implements DjBrain {
  async decideNext(input: DjDecisionInput): Promise<DjDecision> {
    if (input.action) {
      return {
        kind: 'control',
        action: input.action,
        djText: input.action === 'skip' ? '好，我给你切下一首。' : '收到。',
        quiet: input.action === 'quiet',
      };
    }

    if (input.requestText) {
      return {
        kind: 'play_track',
        searchQuery: input.requestText,
        djText: `收到，我按「${input.requestText}」这个方向来接一首。`,
        quiet: false,
      };
    }

    return {
      kind: 'play_track',
      searchQuery: `${input.context.timeOfDay} daily recommendation`,
      djText: '我先按现在的时间和你的日常推荐来开一首。',
      quiet: false,
    };
  }
}

export class PiDjBrain implements DjBrain {
  constructor(private readonly fallback = new FallbackDjBrain()) {}

  async decideNext(input: DjDecisionInput): Promise<DjDecision> {
    return this.fallback.decideNext(input);
  }
}
```

- [ ] **Step 4: Run tests and verification**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/dj-brain.service.test.ts
npm run test:run
npm run build
npm run lint
```

Expected: all commands pass.

- [ ] **Step 5: Commit**

Run:
```bash
cd /Users/piggy/github/FreqRadio
git add backend/src/services/dj-brain.service.ts backend/tests/dj-brain.service.test.ts
git commit -m "feat: add dj brain fallback"
```

---

### Task 6: Build Radio Session Runtime

**Files:**
- Create: `backend/src/services/radio-session.service.ts`
- Modify: `backend/src/services/radio-dj.service.ts` or remove it after replacing imports.
- Modify: `backend/src/routes/radio.ts`
- Modify: `backend/tests/radio-dj.service.test.ts`
- Create: `backend/tests/radio-session.service.test.ts`
- Modify: `backend/tests/radio-routes.test.ts`

**Interfaces:**
- Consumes: `RadioRepository`.
- Consumes: `MusicSkillService`.
- Consumes: `DjBrain`.
- Produces: `RadioSessionService.createOrResume`, `getSnapshot`, `handleUserRequest`, `handleAction`, `handleProgress`.

- [ ] **Step 1: Write failing session service tests**

Create `backend/tests/radio-session.service.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest';
import { RadioSessionService } from '../src/services/radio-session.service.js';
import type { Track } from '../src/types/music.js';

const track: Track = {
  title: 'Time',
  artist: 'Pink Floyd',
  encryptedId: 'encrypted-time',
  originalId: '1002',
  playable: true,
  source: 'search',
  url: 'https://music.163.com/#/song?id=1002',
};

describe('RadioSessionService', () => {
  it('creates a session and emits a snapshot', async () => {
    const repo = {
      createSession: vi.fn(async () => ({
        id: 'session-1',
        userId: 'user-1',
        status: 'idle',
        mode: 'daily',
        quiet: false,
        queue: [],
        startedAt: '2026-06-19T00:00:00.000Z',
        lastActiveAt: '2026-06-19T00:00:00.000Z',
      })),
      appendEvent: vi.fn(),
    };
    const music = {
      ensureReady: vi.fn(async () => ({ ready: true, message: 'ready' })),
      getDailyQueue: vi.fn(async () => [track]),
      playTrack: vi.fn(async () => undefined),
    };
    const brain = {
      decideNext: vi.fn(async () => ({
        kind: 'play_track',
        searchQuery: 'daily',
        djText: '开一首。',
        quiet: false,
      })),
    };

    const service = new RadioSessionService(repo as any, music as any, brain as any);
    const result = await service.createOrResume({ userId: 'user-1', mode: 'daily' });

    expect(result.events[0]).toMatchObject({ type: 'session_snapshot' });
  });

  it('handles setup-required without attempting playback', async () => {
    const repo = { appendEvent: vi.fn() };
    const music = {
      ensureReady: vi.fn(async () => ({ ready: false, reason: 'cli_logged_out', message: 'login needed' })),
    };
    const brain = { decideNext: vi.fn() };

    const service = new RadioSessionService(repo as any, music as any, brain as any);
    const result = await service.handleUserRequest('session-1', 'user-1', '放点歌');

    expect(result.events).toEqual([
      { type: 'setup_required', reason: 'cli_logged_out', message: 'login needed' },
    ]);
    expect(brain.decideNext).not.toHaveBeenCalled();
  });

  it('prepares next track when progress reaches threshold', async () => {
    const repo = {
      getSessionSnapshot: vi.fn(async () => ({
        id: 'session-1',
        userId: 'user-1',
        status: 'playing',
        mode: 'daily',
        quiet: false,
        currentTrack: track,
        queue: [],
        startedAt: '2026-06-19T00:00:00.000Z',
        lastActiveAt: '2026-06-19T00:00:00.000Z',
      })),
      appendEvent: vi.fn(),
      replaceQueue: vi.fn(),
    };
    const music = {
      ensureReady: vi.fn(async () => ({ ready: true, message: 'ready' })),
      getDailyQueue: vi.fn(async () => [track]),
      playTrack: vi.fn(async () => undefined),
    };
    const brain = {
      decideNext: vi.fn(async () => ({
        kind: 'play_track',
        searchQuery: 'daily',
        djText: '下一首来了。',
        quiet: false,
      })),
    };

    const service = new RadioSessionService(repo as any, music as any, brain as any);
    const result = await service.handleProgress('session-1', {
      playing: true,
      progress: 0.86,
      volume: 1,
      timestamp: Date.now(),
    });

    expect(result.events.some((event) => event.type === 'play_song')).toBe(true);
  });
});
```

- [ ] **Step 2: Run session tests to verify failure**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/radio-session.service.test.ts
```

Expected: FAIL because `RadioSessionService` does not exist.

- [ ] **Step 3: Implement session service**

Create `backend/src/services/radio-session.service.ts`:
```ts
import type { DjBrain } from '../types/dj.js';
import type { Track } from '../types/music.js';
import type { ClientRadioEvent, RadioMode, ServerRadioEvent } from '../types/radio.js';
import type { MusicSkillService } from './music-skill.service.js';
import type { RadioRepository } from '../repositories/radio.repository.js';

interface CreateInput {
  userId: string;
  mode: RadioMode;
  mood?: string;
}

export class RadioSessionService {
  constructor(
    private readonly repo: RadioRepository,
    private readonly music: MusicSkillService,
    private readonly brain: DjBrain
  ) {}

  async createOrResume(input: CreateInput): Promise<{ events: ServerRadioEvent[] }> {
    const session = await this.repo.createSession(input);
    const events: ServerRadioEvent[] = [{ type: 'session_snapshot', session }];
    await this.repo.appendEvent(session.id, events[0]);
    return { events };
  }

  async getSnapshot(sessionId: string) {
    return this.repo.getSessionSnapshot(sessionId);
  }

  async handleUserRequest(sessionId: string, userId: string, text: string): Promise<{ events: ServerRadioEvent[] }> {
    const ready = await this.music.ensureReady();
    if (!ready.ready) {
      const event: ServerRadioEvent = { type: 'setup_required', reason: ready.reason, message: ready.message };
      await this.repo.appendEvent(sessionId, event);
      return { events: [event] };
    }

    const decision = await this.brain.decideNext({
      userId,
      requestText: text,
      context: { localTime: new Date().toISOString(), timeOfDay: 'day' },
      recentTracks: [],
    });

    if (decision.kind !== 'play_track') {
      const event: ServerRadioEvent = { type: 'dj_speak', text: decision.djText };
      await this.repo.appendEvent(sessionId, event);
      return { events: [event] };
    }

    const tracks = await this.music.searchPlayable(decision.searchQuery, `用户点歌：${text}`);
    return this.playFirstTrack(sessionId, decision.djText, tracks);
  }

  async handleAction(sessionId: string, userId: string, action: ClientRadioEvent & { type: 'quick_action' }) {
    const decision = await this.brain.decideNext({
      userId,
      action: action.action,
      context: { localTime: new Date().toISOString(), timeOfDay: 'day' },
      recentTracks: [],
    });

    const event: ServerRadioEvent = { type: 'dj_speak', text: decision.djText };
    await this.repo.appendEvent(sessionId, event);
    return { events: [event] };
  }

  async handleProgress(sessionId: string, status: Extract<ClientRadioEvent, { type: 'playback_status' }> | { playing: boolean; progress: number; volume: number; timestamp: number }) {
    if (!status.playing || status.progress < 0.85) return { events: [] as ServerRadioEvent[] };
    const tracks = await this.music.getDailyQueue(5);
    return this.playFirstTrack(sessionId, '下一首来了。', tracks);
  }

  private async playFirstTrack(sessionId: string, text: string, tracks: Track[]) {
    const track = tracks[0];
    if (!track) {
      const event: ServerRadioEvent = { type: 'error', code: 'no_track', message: 'No playable track found', recoverable: true };
      await this.repo.appendEvent(sessionId, event);
      return { events: [event] };
    }

    await this.music.playTrack(track);
    await this.repo.replaceQueue(sessionId, tracks.slice(1));
    const events: ServerRadioEvent[] = [
      { type: 'dj_speak', text },
      { type: 'play_song', track, queue: tracks.slice(1) },
    ];
    for (const event of events) await this.repo.appendEvent(sessionId, event);
    return { events };
  }
}
```

- [ ] **Step 4: Replace radio routes with session routes**

Modify `backend/src/routes/radio.ts` to use `RadioRepository`, `MusicSkillService`, `FallbackDjBrain`, and `RadioSessionService`. Preserve dependency injection through route options for tests.

Use this route skeleton:
```ts
import type { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { RadioRepository } from '../repositories/radio.repository.js';
import { FallbackDjBrain } from '../services/dj-brain.service.js';
import { MusicSkillService } from '../services/music-skill.service.js';
import { NcmCliService } from '../services/ncm-cli.service.js';
import { RadioSessionService } from '../services/radio-session.service.js';

interface RadioRoutesOptions extends FastifyPluginOptions {
  sessionService?: RadioSessionService;
}

export default async function radioRoutes(fastify: FastifyInstance, options: RadioRoutesOptions) {
  const sessionService =
    options.sessionService ??
    new RadioSessionService(
      new RadioRepository(fastify.prisma),
      new MusicSkillService(new NcmCliService()),
      new FallbackDjBrain()
    );

  fastify.post<{ Body: { userId: string; mode?: 'daily' | 'request' | 'autopilot'; mood?: string } }>(
    '/sessions',
    {
      schema: {
        body: {
          type: 'object',
          required: ['userId'],
          properties: {
            userId: { type: 'string', minLength: 1 },
            mode: { type: 'string', enum: ['daily', 'request', 'autopilot'] },
            mood: { type: 'string' },
          },
        },
      },
    },
    async (request, reply) => {
      const result = await sessionService.createOrResume({
        userId: request.body.userId,
        mode: request.body.mode ?? 'daily',
        mood: request.body.mood,
      });
      return reply.send(result);
    }
  );

  fastify.get<{ Params: { id: string } }>('/sessions/:id', async (request, reply) => {
    const session = await sessionService.getSnapshot(request.params.id);
    if (!session) return reply.code(404).send({ error: 'Not Found', message: 'Session not found' });
    return reply.send({ session });
  });

  fastify.post<{ Params: { id: string }; Body: { userId: string; text: string } }>(
    '/sessions/:id/request',
    async (request, reply) => {
      const result = await sessionService.handleUserRequest(request.params.id, request.body.userId, request.body.text);
      return reply.send(result);
    }
  );

  fastify.post<{ Params: { id: string }; Body: { userId: string; action: 'random' | 'skip' | 'quiet' | 'favorite' | 'pause' | 'resume' } }>(
    '/sessions/:id/actions',
    async (request, reply) => {
      const result = await sessionService.handleAction(request.params.id, request.body.userId, {
        type: 'quick_action',
        action: request.body.action,
        timestamp: Date.now(),
      });
      return reply.send(result);
    }
  );

  fastify.post<{ Params: { id: string }; Body: { playing: boolean; progress: number; volume: number; timestamp?: number } }>(
    '/sessions/:id/progress',
    async (request, reply) => {
      const result = await sessionService.handleProgress(request.params.id, {
        type: 'playback_status',
        playing: request.body.playing,
        progress: request.body.progress,
        volume: request.body.volume,
        timestamp: request.body.timestamp ?? Date.now(),
      });
      return reply.send(result);
    }
  );
}
```

Update `backend/tests/radio-routes.test.ts` so each route asserts it returns `{ events }` or `{ session }`, and no response contains raw CLI fields such as `stdout` or `stderr`.

- [ ] **Step 5: Run tests and verification**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/radio-session.service.test.ts tests/radio-routes.test.ts
npm run test:run
npm run build
npm run lint
```

Expected: all commands pass.

- [ ] **Step 6: Commit**

Run:
```bash
cd /Users/piggy/github/FreqRadio
git add backend/src/services/radio-session.service.ts backend/src/routes/radio.ts backend/tests/radio-session.service.test.ts backend/tests/radio-routes.test.ts backend/src/services/radio-dj.service.ts backend/tests/radio-dj.service.test.ts
git commit -m "feat: add persistent radio session runtime"
```

---

### Task 7: Add Realtime WebSocket Gateway

**Files:**
- Create: `backend/src/plugins/websocket.ts`
- Create: `backend/src/realtime/radio.gateway.ts`
- Modify: `backend/src/app.ts`
- Create: `backend/tests/realtime-radio.gateway.test.ts`

**Interfaces:**
- Consumes: `RadioSessionService`.
- Consumes: `ClientRadioEvent` and `ServerRadioEvent`.
- Produces: `/api/radio/live/:sessionId` WebSocket endpoint.

- [ ] **Step 1: Write failing gateway tests**

Create `backend/tests/realtime-radio.gateway.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest';
import { createRadioMessageHandler } from '../src/realtime/radio.gateway.js';

describe('radio realtime gateway', () => {
  it('responds to ping with pong', async () => {
    const service = {};
    const send = vi.fn();
    const handler = createRadioMessageHandler(service as any, {
      sessionId: 'session-1',
      userId: 'user-1',
      send,
    });

    await handler(JSON.stringify({ type: 'ping', timestamp: 123 }));

    expect(send).toHaveBeenCalledWith({ type: 'pong', timestamp: 123 });
  });

  it('routes user_request messages to the session service', async () => {
    const service = {
      handleUserRequest: vi.fn(async () => ({
        events: [{ type: 'dj_speak', text: '好。' }],
      })),
    };
    const send = vi.fn();
    const handler = createRadioMessageHandler(service as any, {
      sessionId: 'session-1',
      userId: 'user-1',
      send,
    });

    await handler(JSON.stringify({ type: 'user_request', text: '放点歌', timestamp: 123 }));

    expect(service.handleUserRequest).toHaveBeenCalledWith('session-1', 'user-1', '放点歌');
    expect(send).toHaveBeenCalledWith({ type: 'dj_speak', text: '好。' });
  });

  it('emits recoverable errors for invalid messages', async () => {
    const send = vi.fn();
    const handler = createRadioMessageHandler({} as any, {
      sessionId: 'session-1',
      userId: 'user-1',
      send,
    });

    await handler('{bad json');

    expect(send).toHaveBeenCalledWith({
      type: 'error',
      code: 'invalid_message',
      message: 'Invalid realtime message',
      recoverable: true,
    });
  });
});
```

- [ ] **Step 2: Run gateway tests to verify failure**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/realtime-radio.gateway.test.ts
```

Expected: FAIL because `radio.gateway.ts` does not exist.

- [ ] **Step 3: Implement message handler**

Create `backend/src/realtime/radio.gateway.ts`:
```ts
import type { ClientRadioEvent, ServerRadioEvent } from '../types/radio.js';
import type { RadioSessionService } from '../services/radio-session.service.js';

interface HandlerContext {
  sessionId: string;
  userId: string;
  send(event: ServerRadioEvent): void;
}

export function createRadioMessageHandler(service: RadioSessionService, context: HandlerContext) {
  return async (raw: string) => {
    let message: ClientRadioEvent;
    try {
      message = JSON.parse(raw) as ClientRadioEvent;
    } catch {
      context.send({ type: 'error', code: 'invalid_message', message: 'Invalid realtime message', recoverable: true });
      return;
    }

    if (message.type === 'ping') {
      context.send({ type: 'pong', timestamp: message.timestamp });
      return;
    }

    if (message.type === 'user_request') {
      const result = await service.handleUserRequest(context.sessionId, context.userId, message.text);
      result.events.forEach(context.send);
      return;
    }

    if (message.type === 'playback_status') {
      const result = await service.handleProgress(context.sessionId, message);
      result.events.forEach(context.send);
      return;
    }

    if (message.type === 'quick_action') {
      const result = await service.handleAction(context.sessionId, context.userId, message);
      result.events.forEach(context.send);
      return;
    }

    context.send({ type: 'error', code: 'unsupported_message', message: 'Unsupported realtime message', recoverable: true });
  };
}
```

- [ ] **Step 4: Register websocket plugin**

Create `backend/src/plugins/websocket.ts`:
```ts
import fastifyWebsocket from '@fastify/websocket';
import fastifyPlugin from 'fastify-plugin';
import type { FastifyPluginAsync } from 'fastify';

const websocketPlugin: FastifyPluginAsync = async (fastify) => {
  await fastify.register(fastifyWebsocket);
};

export default fastifyPlugin(websocketPlugin, { name: 'websocket' });
```

Modify `backend/src/app.ts` to register `websocketPlugin` before routes.

- [ ] **Step 5: Add `/api/radio/live/:sessionId` route**

In `backend/src/routes/radio.ts`, add a websocket route that builds a message handler:
```ts
fastify.get('/live/:sessionId', { websocket: true }, (socket, request) => {
  const { sessionId } = request.params as { sessionId: string };
  const userId = 'anonymous-dev-user';
  const handler = createRadioMessageHandler(radioSessionService, {
    sessionId,
    userId,
    send: (event) => socket.send(JSON.stringify(event)),
  });

  socket.on('message', async (message) => {
    await handler(message.toString());
  });
});
```

- [ ] **Step 6: Run tests and verification**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/realtime-radio.gateway.test.ts
npm run test:run
npm run build
npm run lint
```

Expected: all commands pass.

- [ ] **Step 7: Commit**

Run:
```bash
cd /Users/piggy/github/FreqRadio
git add backend/src/plugins/websocket.ts backend/src/realtime/radio.gateway.ts backend/src/app.ts backend/src/routes/radio.ts backend/tests/realtime-radio.gateway.test.ts
git commit -m "feat: add radio realtime gateway"
```

---

### Task 8: Add Context, TTS, and Taste Distillation

**Files:**
- Create: `backend/src/services/context.service.ts`
- Create: `backend/src/services/tts.service.ts`
- Create: `backend/src/services/taste.service.ts`
- Create: `backend/src/repositories/taste.repository.ts`
- Create: `backend/src/routes/taste.ts`
- Modify: `backend/src/app.ts`
- Create: `backend/tests/context.service.test.ts`
- Create: `backend/tests/tts.service.test.ts`
- Create: `backend/tests/taste.service.test.ts`

**Interfaces:**
- Produces: `ContextService.getSnapshot(): Promise<ContextSnapshot>`.
- Produces: `TtsService.speak(text: string): Promise<TtsResult>`.
- Produces: `TasteService.distill(userId: string): Promise<TasteProfileDto>`.

- [ ] **Step 1: Write failing context and TTS tests**

Create `backend/tests/context.service.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest';
import { ContextService } from '../src/services/context.service.js';

describe('ContextService', () => {
  it('classifies local time into time of day', async () => {
    const service = new ContextService({ now: () => new Date('2026-06-19T23:30:00.000Z') });

    await expect(service.getSnapshot()).resolves.toMatchObject({
      timeOfDay: 'night',
    });
  });

  it('uses cached weather when weather provider fails', async () => {
    const service = new ContextService({
      now: () => new Date('2026-06-19T10:00:00.000Z'),
      weather: vi.fn(async () => {
        throw new Error('weather down');
      }),
    });

    await expect(service.getSnapshot()).resolves.toMatchObject({
      localTime: expect.any(String),
    });
  });
});
```

Create `backend/tests/tts.service.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest';
import { TtsService } from '../src/services/tts.service.js';

describe('TtsService', () => {
  it('returns text-only when no provider is configured', async () => {
    const service = new TtsService();

    await expect(service.speak('你好')).resolves.toEqual({
      text: '你好',
      mode: 'text_only',
    });
  });

  it('falls back to text-only when provider fails', async () => {
    const service = new TtsService({
      provider: vi.fn(async () => {
        throw new Error('tts down');
      }),
    });

    await expect(service.speak('下一首')).resolves.toEqual({
      text: '下一首',
      mode: 'text_only',
    });
  });
});
```

- [ ] **Step 2: Write failing taste tests**

Create `backend/tests/taste.service.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest';
import { TasteService } from '../src/services/taste.service.js';

describe('TasteService', () => {
  it('distills a statistical profile when no LLM is configured', async () => {
    const music = {
      getLikedSongs: vi.fn(async () => [
        { title: 'Time', artist: 'Pink Floyd', source: 'liked' },
        { title: 'Money', artist: 'Pink Floyd', source: 'liked' },
        { title: 'Heroes', artist: 'David Bowie', source: 'liked' },
      ]),
    };
    const repo = {
      saveProfile: vi.fn(async (_userId, profile) => profile),
    };

    const service = new TasteService(music as any, repo as any);

    await expect(service.distill('user-1')).resolves.toMatchObject({
      summary: expect.stringContaining('Pink Floyd'),
      topArtists: ['Pink Floyd', 'David Bowie'],
      sourceCounts: { likedSongs: 3 },
    });
  });
});
```

- [ ] **Step 3: Run tests to verify failure**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/context.service.test.ts tests/tts.service.test.ts tests/taste.service.test.ts
```

Expected: FAIL because services do not exist.

- [ ] **Step 4: Implement context service**

Create `backend/src/services/context.service.ts`:
```ts
import type { ContextSnapshot } from '../types/context.js';

interface ContextOptions {
  now?: () => Date;
  weather?: () => Promise<{ summary: string; temperatureC?: number }>;
}

export class ContextService {
  constructor(private readonly options: ContextOptions = {}) {}

  async getSnapshot(): Promise<ContextSnapshot> {
    const now = this.options.now ? this.options.now() : new Date();
    let weather: ContextSnapshot['weather'];
    if (this.options.weather) {
      try {
        weather = await this.options.weather();
      } catch {
        weather = undefined;
      }
    }

    return {
      localTime: now.toISOString(),
      timeOfDay: classifyTime(now),
      weather,
    };
  }
}

function classifyTime(date: Date): ContextSnapshot['timeOfDay'] {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 18) return 'day';
  if (hour >= 18 && hour < 22) return 'evening';
  return 'night';
}
```

- [ ] **Step 5: Implement TTS service**

Create `backend/src/services/tts.service.ts`:
```ts
import type { TtsResult } from '../types/context.js';

type TtsProvider = (text: string) => Promise<Omit<TtsResult, 'text'>>;

export class TtsService {
  constructor(private readonly options: { provider?: TtsProvider } = {}) {}

  async speak(text: string): Promise<TtsResult> {
    if (!this.options.provider) return { text, mode: 'text_only' };

    try {
      const result = await this.options.provider(text);
      return { text, ...result, mode: result.audioUrl ? 'audio' : 'text_only' };
    } catch {
      return { text, mode: 'text_only' };
    }
  }
}
```

- [ ] **Step 6: Implement taste service and route**

Create `backend/src/services/taste.service.ts`:
```ts
interface TasteTrack {
  title: string;
  artist: string;
  source?: string;
}

interface TasteMusicPort {
  getLikedSongs?(): Promise<TasteTrack[]>;
}

interface TasteRepositoryPort {
  saveProfile(userId: string, profile: TasteProfileDto): Promise<TasteProfileDto>;
}

export interface TasteProfileDto {
  summary: string;
  topArtists: string[];
  sourceCounts: { likedSongs: number };
  updatedAt: string;
}

export class TasteService {
  constructor(
    private readonly music: TasteMusicPort,
    private readonly repo: TasteRepositoryPort
  ) {}

  async distill(userId: string): Promise<TasteProfileDto> {
    const likedSongs = this.music.getLikedSongs ? await this.music.getLikedSongs() : [];
    const artistCounts = new Map<string, number>();
    likedSongs.forEach((track) => artistCounts.set(track.artist, (artistCounts.get(track.artist) ?? 0) + 1));
    const topArtists = [...artistCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([artist]) => artist);

    const profile: TasteProfileDto = {
      summary: topArtists.length ? `偏好艺术家：${topArtists.slice(0, 3).join('、')}` : '暂无足够音乐数据。',
      topArtists,
      sourceCounts: { likedSongs: likedSongs.length },
      updatedAt: new Date().toISOString(),
    };

    return this.repo.saveProfile(userId, profile);
  }
}
```

Create `backend/src/repositories/taste.repository.ts`:
```ts
import type { PrismaClient } from '@prisma/client';
import type { TasteProfileDto } from '../services/taste.service.js';

export class TasteRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async saveProfile(userId: string, profile: TasteProfileDto): Promise<TasteProfileDto> {
    await this.prisma.tasteProfile.upsert({
      where: { userId },
      create: {
        userId,
        profile,
        lastDistilledAt: new Date(profile.updatedAt),
      },
      update: {
        profile,
        lastDistilledAt: new Date(profile.updatedAt),
      },
    });
    return profile;
  }

  async getProfile(userId: string): Promise<TasteProfileDto | null> {
    const row = await this.prisma.tasteProfile.findUnique({ where: { userId } });
    return row ? (row.profile as unknown as TasteProfileDto) : null;
  }
}
```

Create `backend/src/routes/taste.ts`:
```ts
import type { FastifyInstance } from 'fastify';
import { TasteRepository } from '../repositories/taste.repository.js';
import { MusicSkillService } from '../services/music-skill.service.js';
import { NcmCliService } from '../services/ncm-cli.service.js';
import { TasteService } from '../services/taste.service.js';

export default async function tasteRoutes(fastify: FastifyInstance) {
  const repo = new TasteRepository(fastify.prisma);
  const service = new TasteService(new MusicSkillService(new NcmCliService()), repo);

  fastify.post<{ Body: { userId: string } }>('/distill', async (request, reply) => {
    const profile = await service.distill(request.body.userId);
    return reply.send({ profile });
  });

  fastify.get<{ Querystring: { userId: string } }>('/profile', async (request, reply) => {
    const profile = await repo.getProfile(request.query.userId);
    if (!profile) return reply.code(404).send({ error: 'Not Found', message: 'Taste profile not found' });
    return reply.send({ profile });
  });
}
```

Register `tasteRoutes` in `backend/src/app.ts` with prefix `/api/taste`.

- [ ] **Step 7: Run tests and verification**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/context.service.test.ts tests/tts.service.test.ts tests/taste.service.test.ts
npm run test:run
npm run build
npm run lint
```

Expected: all commands pass.

- [ ] **Step 8: Commit**

Run:
```bash
cd /Users/piggy/github/FreqRadio
git add backend/src/services/context.service.ts backend/src/services/tts.service.ts backend/src/services/taste.service.ts backend/src/repositories/taste.repository.ts backend/src/routes/taste.ts backend/src/app.ts backend/tests/context.service.test.ts backend/tests/tts.service.test.ts backend/tests/taste.service.test.ts
git commit -m "feat: add context tts and taste services"
```

---

### Task 9: Add Scheduler, Redis Plugin, and Operations Health

**Files:**
- Create: `backend/src/plugins/redis.ts`
- Create: `backend/src/services/scheduler.service.ts`
- Create: `backend/src/services/ops-health.service.ts`
- Create: `backend/src/routes/ops.ts`
- Modify: `backend/src/app.ts`
- Modify: `backend/src/config/env.ts`
- Modify: `backend/.env.example`
- Create: `backend/tests/scheduler.service.test.ts`
- Create: `backend/tests/ops-health.service.test.ts`

**Interfaces:**
- Produces: `SchedulerService.runDueJobs(): Promise<void>`.
- Produces: `OpsHealthService.getHealth(): Promise<OpsHealth>`.
- Produces: `GET /api/ops/health`.

- [ ] **Step 1: Write failing scheduler and health tests**

Create `backend/tests/scheduler.service.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest';
import { SchedulerService } from '../src/services/scheduler.service.js';

describe('SchedulerService', () => {
  it('runs cleanup and taste refresh jobs behind a lock', async () => {
    const lock = {
      withLock: vi.fn(async (_key, fn) => fn()),
    };
    const jobs = {
      cleanupSessions: vi.fn(async () => undefined),
      refreshTasteProfiles: vi.fn(async () => undefined),
    };

    const scheduler = new SchedulerService(lock as any, jobs);
    await scheduler.runDueJobs();

    expect(lock.withLock).toHaveBeenCalledWith('scheduler:due-jobs', expect.any(Function));
    expect(jobs.cleanupSessions).toHaveBeenCalled();
    expect(jobs.refreshTasteProfiles).toHaveBeenCalled();
  });
});
```

Create `backend/tests/ops-health.service.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest';
import { OpsHealthService } from '../src/services/ops-health.service.js';

describe('OpsHealthService', () => {
  it('reports component health without secrets', async () => {
    const health = new OpsHealthService({
      database: vi.fn(async () => true),
      redis: vi.fn(async () => false),
      cli: vi.fn(async () => ({ installed: false, configured: false, loggedIn: false, message: 'missing' })),
      pi: vi.fn(async () => true),
      tts: vi.fn(async () => true),
    });

    await expect(health.getHealth()).resolves.toEqual({
      status: 'degraded',
      components: {
        database: { ok: true },
        redis: { ok: false },
        cli: { ok: false, message: 'missing' },
        pi: { ok: true },
        tts: { ok: true },
      },
    });
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/scheduler.service.test.ts tests/ops-health.service.test.ts
```

Expected: FAIL because services do not exist.

- [ ] **Step 3: Add Redis environment config**

Modify `backend/.env.example`:
```bash
REDIS_URL="redis://localhost:6379"
```

Modify `backend/src/config/env.ts` to include:
```ts
redis: {
  url: process.env.REDIS_URL || 'redis://localhost:6379',
}
```

- [ ] **Step 4: Implement Redis plugin**

Create `backend/src/plugins/redis.ts`:
```ts
import Redis from 'ioredis';
import fastifyPlugin from 'fastify-plugin';
import type { FastifyPluginAsync } from 'fastify';
import { loadEnv } from '../config/env.js';

declare module 'fastify' {
  interface FastifyInstance {
    redis: Redis;
  }
}

const redisPlugin: FastifyPluginAsync = async (fastify) => {
  const env = loadEnv();
  const redis = new Redis(env.redis.url, { lazyConnect: true });
  try {
    await redis.connect();
  } catch (error) {
    fastify.log.warn({ error }, 'Redis unavailable; continuing with degraded features');
  }
  fastify.decorate('redis', redis);
  fastify.addHook('onClose', async () => {
    redis.disconnect();
  });
};

export default fastifyPlugin(redisPlugin, { name: 'redis' });
```

- [ ] **Step 5: Implement scheduler and health services**

Create `backend/src/services/scheduler.service.ts`:
```ts
interface LockPort {
  withLock<T>(key: string, fn: () => Promise<T>): Promise<T>;
}

interface SchedulerJobs {
  cleanupSessions(): Promise<void>;
  refreshTasteProfiles(): Promise<void>;
}

export class SchedulerService {
  constructor(
    private readonly lock: LockPort,
    private readonly jobs: SchedulerJobs
  ) {}

  async runDueJobs(): Promise<void> {
    await this.lock.withLock('scheduler:due-jobs', async () => {
      await this.jobs.cleanupSessions();
      await this.jobs.refreshTasteProfiles();
    });
  }
}
```

Create `backend/src/services/ops-health.service.ts`:
```ts
interface HealthPorts {
  database(): Promise<boolean>;
  redis(): Promise<boolean>;
  cli(): Promise<{ installed: boolean; configured: boolean; loggedIn: boolean; message: string }>;
  pi(): Promise<boolean>;
  tts(): Promise<boolean>;
}

export class OpsHealthService {
  constructor(private readonly ports: HealthPorts) {}

  async getHealth() {
    const [database, redis, cli, pi, tts] = await Promise.all([
      this.ports.database(),
      this.ports.redis(),
      this.ports.cli(),
      this.ports.pi(),
      this.ports.tts(),
    ]);

    const cliOk = cli.installed && cli.configured && cli.loggedIn;
    const components = {
      database: { ok: database },
      redis: { ok: redis },
      cli: { ok: cliOk, message: cli.message },
      pi: { ok: pi },
      tts: { ok: tts },
    };

    const status = Object.values(components).every((component) => component.ok) ? 'ok' : 'degraded';
    return { status, components };
  }
}
```

- [ ] **Step 6: Add ops route**

Create `backend/src/routes/ops.ts`:
```ts
import type { FastifyInstance } from 'fastify';
import { OpsHealthService } from '../services/ops-health.service.js';
import { NcmCliService } from '../services/ncm-cli.service.js';

export default async function opsRoutes(fastify: FastifyInstance) {
  fastify.get('/health', async (_request, reply) => {
    const service = new OpsHealthService({
      database: async () => {
        await fastify.prisma.$queryRaw`SELECT 1`;
        return true;
      },
      redis: async () => {
        try {
          await fastify.redis.ping();
          return true;
        } catch {
          return false;
        }
      },
      cli: async () => new NcmCliService().getStatus(),
      pi: async () => true,
      tts: async () => true,
    });

    return reply.send(await service.getHealth());
  });
}
```

Register `opsRoutes` in `backend/src/app.ts` with prefix `/api/ops`.

- [ ] **Step 7: Run tests and verification**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/scheduler.service.test.ts tests/ops-health.service.test.ts
npm run test:run
npm run build
npm run lint
```

Expected: all commands pass.

- [ ] **Step 8: Commit**

Run:
```bash
cd /Users/piggy/github/FreqRadio
git add backend/src/plugins/redis.ts backend/src/services/scheduler.service.ts backend/src/services/ops-health.service.ts backend/src/routes/ops.ts backend/src/app.ts backend/src/config/env.ts backend/.env.example backend/tests/scheduler.service.test.ts backend/tests/ops-health.service.test.ts
git commit -m "feat: add operations health and scheduler"
```

---

### Task 10: Add Integration Smoke Tests and Frontend Handoff Document

**Files:**
- Create: `backend/tests/integration/radio.integration.test.ts`
- Create: `docs/frontend-handoff/freqradio-backend-contract.md`
- Modify: `backend/README.md`
- Modify: `README.md`

**Interfaces:**
- Consumes all backend routes and realtime event shapes.
- Produces frontend handoff document for Claude.

- [ ] **Step 1: Write integration smoke test**

Create `backend/tests/integration/radio.integration.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';

describe('radio backend integration smoke', () => {
  it('reports CLI setup state through HTTP', async () => {
    const app = await buildApp();
    const response = await app.inject({ method: 'GET', url: '/api/music/status' });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toHaveProperty('status.installed');
    expect(response.json()).not.toHaveProperty('stdout');
  });

  it('reports operations health without throwing when CLI is unavailable', async () => {
    const app = await buildApp();
    const response = await app.inject({ method: 'GET', url: '/api/ops/health' });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toHaveProperty('components.cli');
  });
});
```

- [ ] **Step 2: Run integration smoke test to verify failure or existing gap**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run -- tests/integration/radio.integration.test.ts
```

Expected before all prior tasks are complete: FAIL if `/api/ops/health` is missing. Expected after prior tasks: PASS.

- [ ] **Step 3: Write frontend handoff document**

Create `docs/frontend-handoff/freqradio-backend-contract.md`:
```md
# FreqRadio Backend Contract for Frontend

Frontend owner: Claude.
Backend owner: Codex.

## Do Not Implement In Frontend

- No direct `ncm-cli` calls.
- No NetEase API calls.
- No NetEase QR login flow.
- No Pi decisions.
- No TTS generation.
- No taste distillation.
- No backend scheduling.

## Setup Flow

Call `GET /api/music/status`.

If `status.installed`, `status.configured`, and `status.loggedIn` are all true, show the radio experience.

If any value is false, show setup copy from `status.message`.

## Required HTTP Endpoints

- `GET /health`
- `GET /api/music/status`
- `GET /api/music/capabilities`
- `POST /api/radio/sessions`
- `GET /api/radio/sessions/:id`
- `POST /api/radio/sessions/:id/request`
- `POST /api/radio/sessions/:id/actions`
- `POST /api/radio/sessions/:id/progress`
- `POST /api/taste/distill`
- `GET /api/taste/profile`
- `GET /api/ops/health`

## Realtime

Connect to `/api/radio/live/:sessionId`.

Client events:
- `user_request`
- `playback_status`
- `quick_action`
- `ping`

Server events:
- `setup_required`
- `session_snapshot`
- `dj_speak`
- `play_song`
- `queue_updated`
- `distill_progress`
- `distill_complete`
- `error`
- `pong`
```

- [ ] **Step 4: Update backend README**

Update `backend/README.md` to document CLI setup, radio session endpoints, realtime endpoint, taste endpoints, and ops health.

- [ ] **Step 5: Run final verification**

Run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run test:run
npm run build
npm run lint
```

Then run:
```bash
cd /Users/piggy/github/FreqRadio/backend
npm run dev
```

In another terminal:
```bash
curl -s http://localhost:3000/health
curl -s http://localhost:3000/api/music/status
curl -s http://localhost:3000/api/ops/health
```

Expected:
- `/health` returns status `ok`.
- `/api/music/status` returns setup state and no raw CLI output.
- `/api/ops/health` returns component health.

Stop the dev server with `Ctrl+C`.

- [ ] **Step 6: Commit**

Run:
```bash
cd /Users/piggy/github/FreqRadio
git add backend/tests/integration/radio.integration.test.ts docs/frontend-handoff/freqradio-backend-contract.md backend/README.md README.md
git commit -m "docs: add frontend backend handoff"
```

---

## Final Verification Checklist

- [ ] `npm run test:run` passes.
- [ ] `npm run build` passes.
- [ ] `npm run lint` passes.
- [ ] Backend starts with `npm run dev`.
- [ ] `/health` returns `ok`.
- [ ] `/api/music/status` returns CLI setup state.
- [ ] `/api/ops/health` returns component health.
- [ ] No frontend files changed.
- [ ] No NetEase credentials stored in schema, docs, logs, or env examples.
- [ ] `docs/frontend-handoff/freqradio-backend-contract.md` exists for Claude.
