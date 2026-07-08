# FreqRadio Route A Full Repair Design

## Goal

Repair FreqRadio into a credible local-first AI DJ product: the backend runs beside host `ncm-cli`, music plays on that host, the browser is the authenticated control and DJ surface, and the DJ behaves like a small tool-using harness with real user context.

## Non-Goals

- No browser NetEase audio streaming.
- No server-side music relay or transcoding.
- No NetEase cookie storage in this app.
- No large framework migration to Hermes/Pi until the local harness shape is proven.

## Product Definition

FreqRadio Route A is a private local radio harness. A user logs into the web app, completes NetEase setup in host `ncm-cli`, then uses the browser to talk to the DJ. The backend owns search, queue, playback controls, taste distillation, and host playback polling. The user hears music from the host machine where `ncm-cli play` runs.

## Repair Scope

### 1. Local Playback Truth

The UI and docs must never imply browser audio streaming. `play_song.track.url` is metadata/share URL only. Real audio playback is host `ncm-cli` playback. Backend WebSocket polling reads host playback state and drives automatic next-track behavior.

Acceptance:
- A user request can search, select, and play a host track.
- Host playback startup does not wait for the long-running `ncm-cli play` process.
- `setup_required` is emitted before playback attempts when `ncm-cli` is missing, unconfigured, or logged out.
- Browser controls call backend quick actions, not local audio APIs.

### 2. Agent Harness Minimum

The DJ brain must not be only a query rewriter. It needs one tool loop:

1. Decide intent from user/action/context/taste.
2. Backend executes the search/recommendation tool.
3. LLM sees candidates and chooses a track when configured.
4. Fallback chooses the first playable candidate.
5. Playback and DJ speech events include `source: "llm" | "fallback"`.

Acceptance:
- MiMo can choose among search candidates.
- Fallback remains deterministic.
- LLM failures never block playback when fallback candidates exist.

### 3. User Data and Taste

Taste profiles must be built from available local evidence: host CLI liked songs when available, backend play history, and current/recent playback. LLM distillation is optional and falls back to local statistics.

Acceptance:
- `TasteService` saves `summarySource: "llm" | "fallback"`.
- `RadioSessionService` sends saved taste profile, recent tracks, and current track into DJ decisions.
- Empty evidence produces a useful fallback profile.

### 4. Scheduler

The scheduler must not contain an empty taste refresh job. It should run only real, bounded work. The minimum useful behavior is cleanup plus refreshing stale profiles for users with recent play history.

Acceptance:
- Scheduler has a real `refreshTasteProfiles` path or the job is removed.
- It does not refresh every user forever without a limit.

### 5. Frontend State and Error UX

The frontend should represent Route A honestly and show backend state. It should surface setup/error/reconnect states and disable only controls that are truly unavailable.

Acceptance:
- DJ card shows whether the current speech came from LLM or fallback.
- Player card shows host playback metadata and queue/progress state.
- WebSocket setup/errors update store state instead of only logging.

### 6. Auth and Release Safety

`AUTH_BYPASS` must not silently leak into production. Dev bypass is allowed only in explicit non-production mode.

Acceptance:
- Production startup rejects `AUTH_BYPASS=true`.
- Frontend/backend docs describe local setup and auth boundaries.

### 7. Cleanup

Dead or misleading code should be removed when it is no longer used. Historical docs can remain, but current contracts must be source of truth.

Acceptance:
- Unused runtime services/components are removed or marked historical.
- Current README and frontend handoff contract match the implemented Route A protocol.

## Data Flow

```mermaid
flowchart LR
  User["Browser user"] --> WS["Radio WebSocket"]
  WS --> Session["RadioSessionService"]
  Session --> Brain["DjBrain"]
  Brain --> Session
  Session --> Music["MusicSkillService"]
  Music --> CLI["Host ncm-cli"]
  CLI --> Speaker["Host speakers"]
  Session --> Repo["RadioRepository"]
  Taste["TasteService"] --> Repo
  Taste --> Brain
```

## Error Handling

- CLI setup errors become `setup_required`.
- CLI quota/command errors become recoverable `error`.
- LLM decision, candidate choice, taste distillation, and TTS failures fall back without pretending they were LLM output.
- MoreAI/MiniMax TTS is optional, bounded by `MOREAI_TTS_TIMEOUT_MS`, and falls back to text so speech synthesis never holds playback indefinitely.
- Inline TTS data URLs are not persisted.

## Verification

- Backend unit tests for DJ source tagging, candidate choice, playback polling, taste distillation, scheduler, and auth bypass.
- Frontend unit tests for radio store, websocket handling, and control state.
- Backend build/lint and frontend build/type/lint must pass.
- Integration tests must either pass against a reachable test database or clearly skip/report when the configured database is unavailable.
