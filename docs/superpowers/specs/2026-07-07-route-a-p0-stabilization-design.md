# Route A P0 Stabilization Design

## Goal

Make FreqRadio credible as a local-first private AI DJ: music playback stays on the host through `ncm-cli`, the browser is the control and DJ surface, and the DJ brain receives real taste context instead of empty placeholders.

## Product Boundary

Route A means no browser NetEase audio streaming and no server audio relay. The backend controls host `ncm-cli`; the user hears music from the same machine running the backend. The frontend should describe that honestly.

## Current Completed Baseline

- Radio decisions now receive `tasteProfile`, recent tracks, and current track.
- `dj_speak` events carry `source: "llm" | "fallback"` so silent fallback is visible.
- Inline TTS `data:` URLs are returned live but stripped before event persistence.
- WebSocket sessions poll host playback state through existing `ncm-cli state` support and reuse the current progress-to-next-track logic.
- Docs and UI copy now describe local-first playback instead of browser music streaming.

## Remaining P0 Fix

Taste distillation still uses only a local statistical summary. Keep that fallback, but when MiMo LLM credentials are configured, ask the LLM for a short structured taste summary from the same evidence. Store the result in the existing JSON profile shape, with a `summarySource` marker.

## Architecture

`TasteService` remains the owner of evidence collection and persistence. It builds the deterministic fallback profile first, then optionally calls a small `TasteDistiller` provider. If the provider fails, returns invalid JSON, or produces an empty summary, the fallback profile is saved.

`MimoTasteProvider` reuses the same HTTP pattern as the DJ provider: call `/chat/completions`, request JSON, parse assistant content, and return a compact profile patch. No new dependency and no schema migration.

## Data Flow

1. `/api/taste/distill` calls `TasteService.distill(userId)`.
2. `TasteService` collects liked songs when a local music port provides them, plus backend play history from `TasteRepository`.
3. `TasteService` computes the fallback profile.
4. If a `TasteDistiller` exists and evidence is non-empty, it asks for an LLM profile patch.
5. `TasteService` merges safe LLM fields over deterministic counts and timestamps, then saves the profile JSON.
6. `RadioSessionService` already loads that saved profile and sends it to the DJ brain.

## Error Handling

- LLM failure is non-fatal; fallback profile is saved.
- Empty evidence skips LLM and saves the empty fallback profile.
- Counts, sample size, and `updatedAt` always come from local code, not the model.

## Testing

- Unit test LLM distillation success.
- Unit test LLM distillation failure falls back.
- Unit test MiMo taste provider parses a structured JSON response.
- Existing route tests keep proving `/api/taste/distill` returns the profile envelope.
