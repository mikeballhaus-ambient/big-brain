# Chat UI

**Product model:** One **agent** in chat — not a persona picker. Knowledge **grows** via datasets and RAG ([`configuration-journey.md`](configuration-journey.md)). **Chat base model variant** (`light` / `balanced` / `quality`) is chosen in **Configure → Runtime** for GPU fit ([`../docs/gpu-model-tiers.md`](../docs/gpu-model-tiers.md)) — **not** in the composer and **not** multiple agents.

**URLs and files are not pasted into chat.** Users add sources in **Grow brain** / **Datasets** (Acquire: file or URL), approve ingest, then chat uses RAG — the composer is questions only.

## Layout

**Header (shell):** On chat routes, page title **Chat** is followed by the active personality name in muted text (default model voice or trained voice name).

```
+--------------------------------------------+
| Session tabs (Dexie / IndexedDB, local)  |
|   + New · close tab · /chat/:sessionId   |
+--------------------------------------------+
|   Message thread (scroll)                  |
|                                            |
+--------------------------------------------+
| Composer + Send (blocked with hint if LLM offline/restarting) |
+--------------------------------------------+
+--------------------------------------------+
```

**v1:** horizontal **session tabs** in chat; history in **Dexie** (browser IndexedDB). Server `GET/POST /sessions` comes later for sync — not required for A3.

Optional later: collapsible **session list** in a drawer — not multiple agents.

## Message types

| Role | Display |
|------|---------|
| User | Right-aligned bubble |
| Assistant | Left-aligned; markdown render |
| System | Hidden (config only) |

## Streaming

- Show typing indicator until first token
- Append tokens to assistant bubble
- On `done` event: finalize assistant bubble

## Provider errors

- Friendly message if runtime LLM unhealthy
- Link to Configure → Runtime

**Send** is disabled while `useServerProcessingActive()` is true (app-wide jobs in the status floater, LLM restart, or LLM unreachable).

## Future

- Toggle RAG on/off per session
- Export conversation
- Feedback thumbs → eval queue