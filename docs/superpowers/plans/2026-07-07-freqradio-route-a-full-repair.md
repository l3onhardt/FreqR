# FreqRadio Route A Full Repair Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Repair all audited gaps for Route A: local playback, minimal agent harness, user taste context, scheduler, frontend state, auth safety, cleanup, and verification.

**Execution Status:** Implemented on `codex/freqradio-route-a-full-repair` and verified with backend unit/lint/build, frontend test/lint/type-check/build, integration skip handling, and `git diff --check`. Follow-up playback stability patch adds nonblocking `ncm-cli play`, MoreAI/MiniMax TTS, and bounded TTS fallback.

**Architecture:** Keep `ncm-cli` as the only NetEase execution path. Add the smallest harness loop around existing `DjBrain`: decide intent, execute backend music tool, let LLM choose from candidates when available, then fallback deterministically. Preserve current Fastify/Prisma/Zustand structure.

**Tech Stack:** TypeScript strict mode, Fastify, Prisma, Vitest, React, Zustand, host `@music163/ncm-cli`, existing MiMo chat-completions HTTP shape.

---

## File Map

- `backend/src/types/dj.ts`: DJ decision and candidate choice contracts.
- `backend/src/services/dj-brain.service.ts`: fallback brain and LLM/fallback wrapper behavior.
- `backend/src/services/mimo-dj.provider.ts`: MiMo decision and candidate choice provider.
- `backend/src/services/radio-session.service.ts`: session orchestration, tool execution, playback, event persistence.
- `backend/src/services/ncm-cli.service.ts`: host CLI boundary and capability parsing.
- `backend/src/services/music-skill.service.ts`: semantic music operations over CLI.
- `backend/src/services/taste.service.ts`: evidence collection, LLM taste distillation, fallback profile.
- `backend/src/services/mimo-taste.provider.ts`: MiMo taste summary provider.
- `backend/src/services/scheduler.service.ts`: bounded scheduled jobs.
- `backend/src/app.ts`: production safety checks and service wiring.
- `backend/src/routes/radio.ts`, `backend/src/routes/taste.ts`, `backend/src/routes/ops.ts`: HTTP/WebSocket protocol wiring.
- `frontend/src/stores/radioStore.ts`: radio state, errors, setup, connection.
- `frontend/src/services/websocket.ts`: realtime event handling.
- `frontend/src/components/radio/*.tsx`: local-first player and DJ UI.
- `docs/frontend-handoff/freqradio-backend-contract.md`, `README.md`, `backend/README.md`: current protocol docs.

## Task 1: Freeze Route A Contract and Remove Misleading Playback Semantics

**Files:**
- Modify: `README.md`
- Modify: `backend/README.md`
- Modify: `docs/frontend-handoff/freqradio-backend-contract.md`
- Modify: `frontend/src/pages/RadioPage.tsx`
- Modify: `frontend/src/pages/SetupPage.tsx`
- Modify: `frontend/src/components/radio/PlayerCard.tsx`

- [ ] Step 1: Confirm docs/UI say music plays on host through `ncm-cli`.
- [ ] Step 2: Remove wording that implies browser audio streaming.
- [ ] Step 3: Run `npm run lint` in `frontend`.
- [ ] Step 4: Run `npm run build` in `frontend`.

## Task 2: DJ Source Transparency and TTS Persistence

**Files:**
- Modify: `backend/src/types/dj.ts`
- Modify: `backend/src/types/radio.ts`
- Modify: `backend/src/services/dj-brain.service.ts`
- Modify: `backend/src/services/mimo-dj.provider.ts`
- Modify: `backend/src/services/radio-session.service.ts`
- Modify: `frontend/src/stores/radioStore.ts`
- Modify: `frontend/src/services/websocket.ts`
- Modify: `frontend/src/components/radio/DJCard.tsx`
- Test: `backend/tests/dj-brain.service.test.ts`
- Test: `backend/tests/radio-session.service.test.ts`
- Test: `frontend/src/stores/radioStore.test.ts`

- [ ] Step 1: Write failing tests for `source: "llm" | "fallback"` on decisions and `dj_speak`.
- [ ] Step 2: Run targeted backend/frontend tests and verify failure.
- [ ] Step 3: Add source fields and strip inline `data:` TTS before persistence.
- [ ] Step 4: Run targeted backend/frontend tests and verify pass.

## Task 3: Backend Playback Self-Drive

**Files:**
- Modify: `backend/src/services/radio-session.service.ts`
- Modify: `backend/src/realtime/radio.gateway.ts`
- Modify: `backend/src/routes/radio.ts`
- Test: `backend/tests/radio-session.service.test.ts`
- Test: `backend/tests/realtime-radio.gateway.test.ts`

- [ ] Step 1: Write failing test for `pollPlayback(sessionId, userId)` using `MusicSkillService.getPlaybackState`.
- [ ] Step 2: Write failing WebSocket polling test.
- [ ] Step 3: Implement polling with existing `handleProgress`.
- [ ] Step 4: Start/stop polling with WebSocket lifecycle.
- [ ] Step 5: Run targeted backend tests.

## Task 4: Minimal Agent Harness Candidate Choice

**Files:**
- Modify: `backend/src/types/dj.ts`
- Modify: `backend/src/services/dj-brain.service.ts`
- Modify: `backend/src/services/mimo-dj.provider.ts`
- Modify: `backend/src/services/radio-session.service.ts`
- Test: `backend/tests/dj-brain.service.test.ts`
- Test: `backend/tests/radio-session.service.test.ts`

- [ ] Step 1: Write failing test: MiMo provider receives candidate tracks and returns chosen `originalId`.
- [ ] Step 2: Write failing test: fallback chooser picks first playable candidate.
- [ ] Step 3: Write failing session test: search returns multiple tracks and brain-selected candidate is played.
- [ ] Step 4: Add optional `chooseTrack(input)` to `DjBrain`.
- [ ] Step 5: Implement fallback and MiMo choice parsing.
- [ ] Step 6: Update `RadioSessionService.playFirstTrack` to call candidate chooser before playback.
- [ ] Step 7: Run targeted backend tests.

## Task 5: Taste and User Context

**Files:**
- Modify: `backend/src/repositories/radio.repository.ts`
- Modify: `backend/src/services/radio-session.service.ts`
- Modify: `backend/src/services/taste.service.ts`
- Create: `backend/src/services/mimo-taste.provider.ts`
- Modify: `backend/src/routes/taste.ts`
- Modify: `backend/src/app.ts`
- Test: `backend/tests/radio-repository.test.ts`
- Test: `backend/tests/radio-session.service.test.ts`
- Test: `backend/tests/taste.service.test.ts`

- [ ] Step 1: Write failing tests for `getTasteProfile` and recent tracks in DJ input.
- [ ] Step 2: Implement repository methods and decision input wiring.
- [ ] Step 3: Write failing tests for LLM taste distillation and fallback.
- [ ] Step 4: Implement `TasteDistiller`, `MimoTasteProvider`, and app wiring.
- [ ] Step 5: Run targeted backend tests.

## Task 6: Scheduler Real Work

**Files:**
- Modify: `backend/src/services/scheduler.service.ts`
- Modify: `backend/src/app.ts`
- Modify: `backend/src/repositories/taste.repository.ts`
- Test: `backend/tests/scheduler.service.test.ts`
- Test: add or update app/scheduler test if needed.

- [ ] Step 1: Write failing test proving scheduler refresh calls real bounded taste refresh work.
- [ ] Step 2: Add repository query for users with recent play history and stale/missing profiles.
- [ ] Step 3: Wire scheduler to distill only a bounded batch.
- [ ] Step 4: Run scheduler tests.

## Task 7: Auth and Production Safety

**Files:**
- Modify: `backend/src/config/env.ts`
- Modify: `backend/src/app.ts`
- Test: `backend/tests/auth.test.ts` or a new focused config/app test.

- [ ] Step 1: Write failing test: production config rejects `AUTH_BYPASS=true`.
- [ ] Step 2: Add config validation.
- [ ] Step 3: Run targeted backend tests.

## Task 8: Frontend Error, Setup, and Connection State

**Files:**
- Modify: `frontend/src/stores/radioStore.ts`
- Modify: `frontend/src/services/types.ts`
- Modify: `frontend/src/services/websocket.ts`
- Modify: `frontend/src/pages/RadioPage.tsx`
- Modify: `frontend/src/components/radio/PlayerCard.tsx`
- Test: `frontend/src/stores/radioStore.test.ts`
- Test: `frontend/src/services/websocket.test.ts`

- [ ] Step 1: Write failing tests for setup/error/connection state updates.
- [ ] Step 2: Add store fields for `setupRequired`, `lastError`, and `connectionState`.
- [ ] Step 3: Update websocket event handling to populate store state.
- [ ] Step 4: Update UI to show compact setup/error state.
- [ ] Step 5: Run targeted frontend tests.

## Task 9: Remove or Quarantine Dead Code

**Files:**
- Delete or quarantine if unused: `backend/src/services/radio-dj.service.ts`
- Delete or quarantine if unused: `frontend/src/components/three/shaders/waveShader.ts`
- Update tests that only cover dead code.

- [ ] Step 1: Use `rg` to prove runtime import status.
- [ ] Step 2: If only tests import dead code, delete code and tests.
- [ ] Step 3: Run backend/frontend tests and build.

## Task 10: Integration Test Environment

**Files:**
- Modify: `backend/tests/integration/*.test.ts`
- Modify: `backend/README.md`
- Possibly modify: `docker-compose.yml`

- [ ] Step 1: Determine whether integration tests should require Docker Postgres or skip when DB is unreachable.
- [ ] Step 2: Implement one behavior explicitly: either documented required DB setup or safe skip with a clear message.
- [ ] Step 3: Run `npm run test:integration` and record exact result.

## Task 11: Full Verification

**Commands:**
- `cd backend; npm run test:unit`
- `cd backend; npm run lint`
- `cd backend; npm run build`
- `cd backend; npm run test:integration`
- `cd frontend; npm run lint`
- `cd frontend; npm run type-check`
- `cd frontend; npm run build`
- `git diff --check`

- [ ] Step 1: Run all commands.
- [ ] Step 2: Fix failures caused by this repair.
- [ ] Step 3: Report any environment-only failures with exact error.

## Task 12: Playback Startup and MoreAI TTS Stability

**Files:**
- Modify: `backend/src/services/ncm-cli.service.ts`
- Modify: `backend/src/services/tts.service.ts`
- Create: `backend/src/services/moreai-tts.provider.ts`
- Modify: `backend/src/config/env.ts`
- Modify: `backend/src/app.ts`
- Modify: `backend/.env.example`
- Modify: `backend/README.md`
- Test: `backend/tests/ncm-cli.service.test.ts`
- Test: `backend/tests/tts.service.test.ts`
- Test: `backend/src/config/env.test.ts`

- [x] Step 1: Write failing test proving `playSong` uses a nonblocking runner instead of waiting on the normal command runner.
- [x] Step 2: Implement fire-and-forget host playback startup for `ncm-cli play`.
- [x] Step 3: Write failing test proving a slow TTS provider falls back to text before the playback response can hang indefinitely.
- [x] Step 4: Add `TtsService` timeout fallback with default `2500ms`.
- [x] Step 5: Add MoreAI/MiniMax T2A provider that decodes `data.audio` hex into `data:audio/mp3;base64`.
- [x] Step 6: Wire `MOREAI_TTS_*` environment settings into app startup without storing real keys in the repository.
- [x] Step 7: Run targeted backend tests, backend unit tests, lint, build, and `git diff --check`.
