# FreqRadio Backend Contract for Frontend

Frontend owner: Claude.
Backend owner: Codex.

This document describes the backend that exists today. Treat it as the source of truth for frontend integration until the backend owner publishes a new contract.

FreqRadio is currently a local-first DJ harness: `ncm-cli` runs and plays music
on the backend host. The frontend must present itself as a control surface, not
as a browser music-streaming player.

## Do Not Implement In Frontend

- Do not implement or shell out to `ncm-cli`.
- Do not call NetEase APIs.
- Do not build a NetEase QR login flow.
- Do not make Pi decisions in the browser.
- Do not generate TTS in the browser.
- Do not perform taste distillation in the browser.
- Do not run backend scheduling in the browser.

The frontend only calls the HTTP and realtime endpoints below, renders setup state, sends user intent and playback state, and plays tracks returned by the backend.

All `/api/radio/*` and `/api/taste/*` routes are authenticated. Use the existing app auth cookie/token. Do not send `userId` in request bodies or query strings; the backend derives the user from the verified session.

## Setup Flow

Call `GET /api/music/status` before showing the radio experience.

If `status.installed`, `status.configured`, and `status.loggedIn` are all true, show the radio UI.

If any value is false, show setup copy from `status.message` and keep playback controls disabled. Do not request provider credentials, do not start a QR flow, and do not bypass setup from the frontend.

Optional: call `GET /api/music/capabilities` to show whether the backend can discover CLI commands. A `503` from this route means setup is incomplete or capability discovery is unavailable; it is not a frontend error.

## Required HTTP Endpoints

### `GET /health`

Returns server liveness.

```json
{
  "status": "ok",
  "timestamp": "2026-06-19T12:00:00.000Z",
  "environment": "development"
}
```

### `GET /api/music/status`

Returns backend-owned music setup state.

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

The response must not include `stdout` or `stderr`.

### `GET /api/music/capabilities`

Returns available CLI commands when discovery works.

```json
{
  "capabilities": [
    { "command": "search", "available": true },
    { "command": "recommend", "available": true },
    { "command": "play", "available": true }
  ]
}
```

When unavailable, expect HTTP `503` with a safe message:

```json
{
  "capabilities": [],
  "status": "setup_required",
  "message": "ncm-cli is not installed. Install with npm install -g @music163/ncm-cli."
}
```

### `POST /api/radio/sessions`

Creates a backend radio session.

Request:

```json
{
  "mode": "daily",
  "mood": "night"
}
```

`mode` is optional and defaults to `daily`. Valid values are `daily`, `request`, and `autopilot`.

Response:

```json
{
  "events": [
    {
      "type": "session_snapshot",
      "session": {
        "id": "session-1",
        "userId": "user-1",
        "status": "idle",
        "mode": "daily",
        "quiet": false,
        "queue": [],
        "startedAt": "2026-06-19T12:00:00.000Z",
        "lastActiveAt": "2026-06-19T12:00:00.000Z"
      }
    }
  ]
}
```

### `GET /api/radio/sessions/:id`

Returns the latest persisted session snapshot.

```json
{
  "session": {
    "id": "session-1",
    "userId": "user-1",
    "status": "idle",
    "mode": "daily",
    "quiet": false,
    "queue": [],
    "startedAt": "2026-06-19T12:00:00.000Z",
    "lastActiveAt": "2026-06-19T12:00:00.000Z"
  }
}
```

Missing sessions return HTTP `404`.

### `POST /api/radio/sessions/:id/request`

Sends a user music request to the backend runtime.

Request:

```json
{
  "text": "play Pink Floyd"
}
```

Response:

```json
{
  "events": [
    { "type": "dj_speak", "text": "Starting with Pink Floyd.", "source": "llm" },
    {
      "type": "play_song",
      "track": {
        "title": "Time",
        "artist": "Pink Floyd",
        "encryptedId": "encrypted-time",
        "originalId": "1002",
        "playable": true,
        "source": "search",
        "url": "https://music.163.com/#/song?id=1002"
      },
      "queue": []
    }
  ]
}
```

If setup is incomplete, the first event can be `setup_required`.

### `POST /api/radio/sessions/:id/actions`

Sends a quick action.

Request:

```json
{
  "action": "skip"
}
```

Valid actions are `random`, `skip`, `quiet`, `favorite`, `pause`, and `resume`.

### `POST /api/radio/sessions/:id/progress`

Reports playback progress from the frontend player.

Request:

```json
{
  "playing": true,
  "progress": 0.9,
  "volume": 1,
  "timestamp": 1781870400000
}
```

`progress` is a number from `0` to `1`.

### `POST /api/taste/distill`

Triggers backend taste distillation for the authenticated user.

Request:

```json
{}
```

Response:

```json
{
  "profile": {
    "summary": "偏好艺术家：Pink Floyd。",
    "summarySource": "llm",
    "topArtists": ["Pink Floyd"],
    "topAlbums": [],
    "topSources": ["search"],
    "sourceCounts": { "likedSongs": 0, "playHistory": 1 },
    "sampleSize": 1,
    "updatedAt": "2026-06-19T12:00:00.000Z"
  }
}
```

`summarySource` is `"llm"` when MiMo distillation produced the summary, otherwise `"fallback"`.

### `GET /api/taste/profile`

Returns the saved taste profile for the authenticated user, or HTTP `404` when none exists.

### `GET /api/ops/health`

Returns component health for operations and diagnostics.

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

Use this for diagnostics panels, not as the main setup gate. The main setup gate is `GET /api/music/status`.

## Realtime

Connect to `/api/radio/live/:sessionId` with a WebSocket after creating or loading a session. The connection is authenticated by the backend; do not include a `userId` in realtime messages.

Client events:

```json
{ "type": "user_request", "text": "play something calmer", "timestamp": 1781870400000 }
```

```json
{
  "type": "playback_status",
  "playing": true,
  "progress": 0.42,
  "currentTrackId": "1002",
  "volume": 1,
  "timestamp": 1781870400000
}
```

```json
{ "type": "quick_action", "action": "skip", "timestamp": 1781870400000 }
```

```json
{ "type": "ping", "timestamp": 1781870400000 }
```

Server events:

- `setup_required`: `{ "type": "setup_required", "reason": "cli_missing", "message": "..." }`
- `session_snapshot`: `{ "type": "session_snapshot", "session": { ... } }`
- `dj_speak`: `{ "type": "dj_speak", "text": "...", "source": "llm" | "fallback", "audioUrl": "...", "durationSeconds": 3 }`
- `play_song`: `{ "type": "play_song", "track": { ... }, "queue": [ ... ] }`
- `queue_updated`: `{ "type": "queue_updated", "queue": [ ... ] }`
- `distill_progress`: `{ "type": "distill_progress", "progress": 0.5, "message": "..." }`
- `distill_complete`: `{ "type": "distill_complete", "profile": { ... } }`
- `error`: `{ "type": "error", "code": "invalid_message", "message": "...", "recoverable": true }`
- `pong`: `{ "type": "pong", "timestamp": 1781870400000 }`

## Track Contract

The frontend receives both IDs and must preserve them when sending player state:

- `originalId`: public song ID, safe for display links.
- `encryptedId`: backend/CLI playback identifier, do not derive or mutate it.

The frontend must not expose raw command output and should ignore any unexpected `stdout` or `stderr` fields if a future backend bug returns them.
