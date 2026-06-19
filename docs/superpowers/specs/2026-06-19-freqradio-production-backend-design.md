# FreqRadio Production Backend Design

## Purpose

Build the backend for FreqRadio as a production-leaning AI radio service while leaving frontend design and implementation to Claude. The backend owns music execution, DJ orchestration, session state, persistence, realtime contracts, context, TTS fallback, and operational checks. The frontend should only consume stable HTTP and realtime contracts.

## Non-Goals

- Do not build or modify frontend pages, components, styling, or browser audio UI.
- Do not call NetEase Cloud Music APIs directly.
- Do not store NetEase App ID, Private Key, QR login cookie, or user NetEase cookie in the application database.
- Do not keep the old `NeteaseCloudMusicApi` or QR-login architecture.

## Current Audit

The existing backend has a solid authentication and database foundation, but the product backend is not complete. The project still contains older documentation that describes `NeteaseCloudMusicApi`, QR login, cookie storage, and a separate `netease-api` service. Those parts conflict with the chosen architecture: Pi plus NetEase skills plus host-installed `ncm-cli`.

The first backend correction already introduced a small `ncm-cli` adapter and radio start endpoint. That is useful scaffolding, but it is not yet a production radio backend. Missing pieces include skill semantics, Pi orchestration, realtime protocol, queue/session state, playback progress handling, history persistence, taste distillation, TTS fallback, context, scheduling, and operational health checks.

## Architecture

The backend will be split into six bounded units.

### 1. NcmCliAdapter

`NcmCliAdapter` is the only code that invokes `ncm-cli`.

Responsibilities:
- Detect whether `ncm-cli` is installed.
- Detect whether `ncm-cli` is configured and logged in.
- Read command availability via `ncm-cli commands` and command-specific help when needed.
- Execute search, daily recommendation, playlist, playback, queue, state, favorite, and control commands.
- Parse CLI output into stable backend DTOs.
- Preserve both encrypted IDs and original numeric IDs.
- Filter unplayable tracks when CLI output exposes visibility/playability.
- Convert expected CLI failures into typed backend errors.

Rules:
- Never store NetEase credentials in FreqRadio.
- Never invent CLI flags; command shapes must be validated against the installed CLI.
- All non-control commands pass a `--userInput` summary when the CLI supports it.
- Any setup failure returns a clear operator action: install, configure, or login.

### 2. MusicSkillLayer

`MusicSkillLayer` converts NetEase skill behavior into backend capabilities.

Responsibilities:
- Expose semantic methods such as `searchSongs`, `getDailyRecommendations`, `getLikedSongs`, `getUserPlaylists`, `getPlaylistTracks`, `playTrack`, `addToQueue`, `favoriteTrack`, and `getPlaybackState`.
- Normalize CLI result formats into one stable `Track` type.
- Maintain recommendation de-duplication.
- Maintain failed-track suppression.
- Provide fallback search strategies when a selected song cannot play.
- Support taste data collection from liked songs, playlists, and recent playback when the CLI exposes those commands.

This layer is where the official NetEase skills behavior belongs. The HTTP routes and DJ orchestrator should not know raw CLI commands.

### 3. PiDjOrchestrator

`PiDjOrchestrator` decides what the DJ does next.

Responsibilities:
- Understand user requests.
- Use taste profile, current context, recent plays, and current track.
- Select the next track or playlist action.
- Write short, natural DJ text.
- Decide when to speak, stay quiet, skip, retry, favorite, or change direction.
- Call `MusicSkillLayer` rather than raw CLI.
- Emit structured decisions.

The Pi dependency must be behind a port:

```ts
interface DjBrain {
  decideNext(input: DjDecisionInput): Promise<DjDecision>;
}
```

Implementations:
- `PiDjBrain`: real Pi integration.
- `FallbackDjBrain`: deterministic local logic for tests, local development, and Pi outages.

The fallback is required so the backend remains runnable even before real Pi credentials or packages are available.

### 4. RadioSessionManager

`RadioSessionManager` owns radio state.

Responsibilities:
- Create, resume, and end user radio sessions.
- Maintain current track, play queue, mode, mood, volume intent, and last activity.
- Accept playback progress updates from the frontend.
- Prepare the next track when progress reaches the configured threshold.
- Recover after reconnect using a session snapshot.
- Expire idle sessions.
- Persist important state to the database.

The session manager is the center of the backend. Routes and realtime handlers should call it rather than assembling DJ logic themselves.

### 5. VoiceAndContext

`VoiceAndContext` enriches DJ decisions.

Responsibilities:
- Resolve time-of-day information.
- Resolve coarse location and weather when available.
- Cache context results to avoid repeated network calls.
- Generate TTS audio when configured.
- Cache common TTS snippets in Redis.
- Fall back to text-only DJ messages when TTS fails or is disabled.

TTS must never block music playback. A failed TTS request emits a normal `dj_speak` text event without `audioUrl`.

### 6. RealtimeGateway

`RealtimeGateway` is the frontend contract.

Use WebSocket unless setup friction becomes excessive; SSE is acceptable only for server-to-client events, but WebSocket is preferred because frontend playback progress and user requests are bidirectional.

Responsibilities:
- Authenticate realtime connections.
- Attach a connection to a user radio session.
- Accept client events.
- Emit stable server events.
- Store important events for replay after reconnect.

## HTTP API

Existing auth routes remain unchanged.

Required backend routes:

- `GET /api/music/status`
  - Returns CLI installation/configuration/login status.

- `GET /api/music/capabilities`
  - Returns installed CLI version and supported command groups.

- `POST /api/radio/sessions`
  - Creates or resumes a radio session.

- `GET /api/radio/sessions/:id`
  - Returns a session snapshot.

- `POST /api/radio/sessions/:id/request`
  - Handles a user text request without requiring the frontend to send a websocket message.

- `POST /api/radio/sessions/:id/actions`
  - Handles quick actions: `skip`, `random`, `quiet`, `favorite`, `pause`, `resume`.

- `POST /api/radio/sessions/:id/progress`
  - Accepts playback progress updates for clients that do not use WebSocket.

- `POST /api/taste/distill`
  - Starts taste distillation for the authenticated user.

- `GET /api/taste/profile`
  - Returns the current taste profile.

- `GET /api/ops/health`
  - Returns database, Redis, CLI, and optional provider health.

## Realtime Protocol

Client to server:

```ts
type ClientEvent =
  | { type: 'user_request'; text: string; timestamp: number }
  | { type: 'playback_status'; playing: boolean; progress: number; currentTrackId?: string; volume: number; timestamp: number }
  | { type: 'quick_action'; action: 'random' | 'skip' | 'quiet' | 'favorite' | 'pause' | 'resume'; timestamp: number }
  | { type: 'ping'; timestamp: number };
```

Server to client:

```ts
type ServerEvent =
  | { type: 'setup_required'; reason: 'cli_missing' | 'cli_unconfigured' | 'cli_logged_out'; message: string }
  | { type: 'session_snapshot'; session: RadioSessionSnapshot }
  | { type: 'dj_speak'; text: string; audioUrl?: string; durationSeconds?: number }
  | { type: 'play_song'; track: Track; queue: Track[] }
  | { type: 'queue_updated'; queue: Track[] }
  | { type: 'distill_progress'; progress: number; message: string }
  | { type: 'distill_complete'; profile: TasteProfileDto }
  | { type: 'error'; code: string; message: string; recoverable: boolean }
  | { type: 'pong'; timestamp: number };
```

The frontend must not receive raw CLI output.

## Data Model

Keep:
- `users`
- `taste_profiles`
- `play_history`

Remove:
- `netease_auth` legacy table. NetEase auth belongs to the host-level `ncm-cli`
  configuration, not the FreqRadio application database.

Add:
- `radio_sessions`
  - user id, status, mode, mood, current track id, started/ended timestamps, last active timestamp.
- `play_queue`
  - session id, track payload, position, status, reason.
- `radio_events`
  - session id, event type, payload, created timestamp, replayable flag.
- `failed_tracks`
  - track original id, encrypted id, reason, failed timestamp, retry-after timestamp.
- `user_preferences`
  - quiet mode, preferred DJ style, preferred language, explicit dislikes.

Enhance:
- `play_history`
  - session id, original id, encrypted id, source, user requested flag, context, failure reason.
- `taste_profiles`
  - status, source summary, raw signal counts, version, updated timestamp.

## Taste Distillation

Taste distillation is a backend job.

Inputs:
- Liked songs.
- User playlists.
- Recent plays when available.
- Existing play history.

Outputs:
- Summary.
- High-frequency artists.
- High-frequency tags.
- Language and era hints.
- Mood/time associations.
- Search keywords.
- Confidence and source counts.

If Pi or LLM is unavailable, distillation should still produce a basic statistical profile from CLI data.

## Scheduling

Scheduling is backend-owned and does not require frontend participation.

Minimum:
- In-process scheduler for local development.
- Persistent schedule records in the database.
- Recovery on process restart.

Production path:
- Redis-backed locks to prevent duplicate jobs.
- Jobs for taste refresh, session cleanup, event cleanup, and optional recurring recommendations.

## Error Handling

Expected failures:
- CLI not installed.
- CLI not configured.
- CLI logged out.
- Command unavailable.
- CLI quota exceeded.
- Track not playable.
- TTS timeout.
- Pi timeout.
- Database or Redis unavailable.

Rules:
- Setup issues produce `setup_required`.
- Track failures trigger fallback selection and record `failed_tracks`.
- TTS failures degrade to text-only DJ events.
- Pi failures use `FallbackDjBrain`.
- Realtime disconnects preserve session state and replay important events.

## Operational Requirements

- Structured logs for DJ decisions, CLI commands, session lifecycle, and provider failures.
- Health endpoint covers app, database, Redis, CLI, Pi, and TTS status.
- Metrics-ready counters for CLI failures, DJ decision latency, TTS failure rate, session count, and track fallback count.
- No secret values in logs.
- No NetEase credential values stored in memory longer than the CLI process requires.

## Testing Strategy

Use test-first implementation.

Required tests:
- `NcmCliAdapter` command construction, parsing, setup failures, and quota failures.
- `MusicSkillLayer` normalization, de-duplication, and fallback selection.
- `PiDjOrchestrator` decision inputs, fallback behavior, and tool calls.
- `RadioSessionManager` create/resume/end, queue updates, progress threshold, reconnect snapshot.
- Realtime protocol event validation.
- Database migrations and repository behavior.
- TTS fallback.
- HTTP route contracts.
- End-to-end backend smoke test with CLI unavailable and with mocked CLI available.

Verification before handoff:
- `npm run test:run`
- `npm run build`
- `npm run lint`
- Backend starts locally.
- `/health`, `/api/music/status`, and `/api/ops/health` return expected responses.

## Frontend Handoff Contract

Claude should receive:
- HTTP endpoint list.
- Realtime event types.
- DTO examples.
- Setup-state copy.
- Session snapshot shape.

Claude should not implement:
- CLI calls.
- Pi decisions.
- TTS generation.
- Taste distillation.
- Backend scheduling.
- Direct NetEase auth or API flows.

## Implementation Phases

### Phase C1: Contract and Documentation Correction

- Rewrite old NetEase API documentation to the CLI architecture.
- Remove the legacy `netease_auth` table from the production schema.
- Freeze HTTP and realtime DTOs.

### Phase C2: Data and Repositories

- Add migrations for sessions, queue, events, failed tracks, and preferences.
- Add typed repositories and tests.

### Phase C3: CLI and Skill Layer

- Harden CLI command discovery, parsing, and typed errors.
- Add skill-level music operations and fallback selection.

### Phase C4: Radio Session Runtime

- Add session manager, queue manager, progress handling, and event store.
- Add HTTP routes and WebSocket gateway.

### Phase C5: DJ Brain, Taste, Context, TTS

- Add Pi port and fallback brain.
- Add taste distillation job.
- Add weather/time context.
- Add TTS with text-only fallback.

### Phase C6: Operations and Handoff

- Add health checks, logs, metrics-friendly counters, cleanup jobs.
- Run full verification.
- Produce frontend handoff document for Claude.
