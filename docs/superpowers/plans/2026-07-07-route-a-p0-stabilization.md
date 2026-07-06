# Route A P0 Stabilization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add LLM-backed taste distillation while preserving the existing local statistical fallback.

**Architecture:** `TasteService` computes the fallback profile first, then optionally asks a `TasteDistiller` for a safe profile patch. `MimoTasteProvider` uses the existing MiMo chat-completions style and returns only structured taste fields.

**Tech Stack:** TypeScript, Vitest, Fastify, Prisma JSON profile storage, existing MiMo HTTP API shape.

---

### Task 1: TasteService LLM Fallback Chain

**Files:**
- Modify: `backend/src/services/taste.service.ts`
- Test: `backend/tests/taste.service.test.ts`

- [ ] **Step 1: Write the failing test**

Add a test proving `TasteService` uses a configured distiller summary and marks `summarySource: "llm"`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- tests/taste.service.test.ts`
Expected: FAIL because `TasteService` has no distiller option.

- [ ] **Step 3: Write minimal implementation**

Add `TasteDistiller`, `summarySource`, and fallback-on-error behavior. Keep counts and timestamps local.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:run -- tests/taste.service.test.ts`
Expected: PASS.

### Task 2: MiMo Taste Provider

**Files:**
- Create: `backend/src/services/mimo-taste.provider.ts`
- Test: `backend/tests/taste.service.test.ts`

- [ ] **Step 1: Write the failing test**

Add a test proving the provider calls `/chat/completions` and parses `summary`, `topArtists`, `topAlbums`, and `topSources`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- tests/taste.service.test.ts`
Expected: FAIL because the provider file does not exist.

- [ ] **Step 3: Write minimal implementation**

Implement the provider with local JSON parsing helpers and no new dependency.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:run -- tests/taste.service.test.ts`
Expected: PASS.

### Task 3: App Wiring

**Files:**
- Modify: `backend/src/routes/taste.ts`
- Modify: `backend/src/app.ts`
- Test: `backend/tests/taste.service.test.ts`

- [ ] **Step 1: Write the failing test**

Add a route construction test showing `tasteRoutes` passes an injected distiller to the default `TasteService`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- tests/taste.service.test.ts`
Expected: FAIL because the route has no distiller option.

- [ ] **Step 3: Write minimal implementation**

Allow `tasteRoutes` to accept `distiller`, and wire `MimoTasteProvider` from app config when MiMo env exists.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:run -- tests/taste.service.test.ts`
Expected: PASS.

### Task 4: Verification

**Files:**
- No code files unless verification exposes a failure.

- [ ] **Step 1: Run backend unit tests**

Run: `npm run test:unit`
Expected: all unit tests pass.

- [ ] **Step 2: Run backend lint and build**

Run: `npm run lint`
Run: `npm run build`
Expected: both pass.

- [ ] **Step 3: Run frontend checks**

Run from `frontend`: `npm run lint`, `npm run type-check`, `npm run build`
Expected: pass; existing large chunk warning may remain.

- [ ] **Step 4: Run integration tests and record environment caveat**

Run: `npm run test:integration`
Expected: may fail if local Postgres/Prisma integration DB is unreachable; report exact result.
