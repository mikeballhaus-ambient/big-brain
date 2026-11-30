# Runtime orchestration (UI-driven)

**Locked:** The user does **not** run `docker compose` by hand for normal product flows. The **Vue UI** triggers work; the **API** is the **supervisor** (compose, `llm` lifecycle, downloads, train profile, ingest jobs) and pushes **real-time progress** over **WebSockets**.

Chat **tokens** stay on **SSE** (`POST /chat/stream`). Everything else operational uses **WebSockets**.

## Principles

1. **One backend door** — Browser talks only to `api` (REST + WS + chat SSE). No direct Chroma/llm/Docker from the UI.
2. **Long work is async** — Every multi-step action returns a **`operationId`** immediately; progress streams on WS until `done` | `failed`.
3. **Idempotent guards** — e.g. cannot **start train** while `llm` is still loaded on a single-GPU host without forced `unloadFirst: true`.
4. **Honest degraded state** — If `llm` is stopped, chat/ingest surfaces show **offline** with actions to start; WS broadcasts `runtime.llm.state`.

## What the API orchestrates

| User action (UI) | Backend does | WS events |
|------------------|--------------|-----------|
| Start / stop / restart **chat runtime** | `docker compose` `start`/`stop`/`restart` **`llm`** (restart is one queued op: stop+rm, then start); after `/v1/models` is up, API runs a **warmup** `chat/completions` (tiny `max_tokens`) before `runtime.llm.ready` | `runtime.llm.*` (`warming` between load and ready) |
| Switch **chat variant** | Stop → verify/download weights → start with new manifest id | `runtime.model.download.*`, `runtime.llm.*` |
| Verify / download models | Manifest-driven pull into `data/models` or HF cache | `runtime.model.download.progress` |
| **Train** (pillar 3) | Stop `llm` if needed → `compose --profile train run …` with GPU | `train.*` |
| Import weights after train | Validate paths → schedule `llm` restart | `runtime.import.*`, `runtime.llm.*` |
| **Ingest** (approve & embed) | Queue job; embed via internal `llm` `/v1/embeddings` | `ingest.*` |
| Grow brain wizard steps | Same job ids; unified event stream | `ingest.*`, `acquire.*` |

The API container holds permission to the **Docker socket** (same pattern as dev container **docker-outside-of-docker**). Compose files remain in `runtime/compose/`; the API wraps documented commands — not arbitrary shell from the UI.

## WebSocket contract

### Connection

| Item | Value |
|------|--------|
| URL | `GET /api/v1/ws` (WebSocket upgrade; Vite proxies in dev) |
| Auth v1 | None (single-user local); close when we add multi-user |
| Heartbeat | Server `ping` every 30s; client `pong` or implicit close |

### Subscribe (optional v1)

Client may send after connect:

```json
{ "type": "subscribe", "channels": ["runtime", "jobs", "train"] }
```

Default: **all channels** for the default workspace.

### Envelope (all server → client)

```ts
type WsEvent = {
  id: string;           // unique event id
  operationId?: string; // ties to REST that started the work
  channel: "runtime" | "jobs" | "train" | "ingest" | "system";
  type: string;         // e.g. runtime.llm.starting
  ts: string;           // ISO-8601
  payload: Record<string, unknown>;
};
```

### REST kickoff + WS follow

```http
POST /api/v1/runtime/llm/stop
→ 202 { operationId: "op_…", status: "accepted" }
```

UI already subscribed on WS receives:

```json
{ "channel": "runtime", "type": "runtime.llm.stopping", "operationId": "op_…", "payload": {} }
{ "channel": "runtime", "type": "runtime.llm.stopped", "operationId": "op_…", "payload": { "vramFreed": true } }
```

### Event catalog (initial)

**Runtime / LLM**

| `type` | Meaning |
|--------|---------|
| `runtime.llm.starting` | Container/process coming up |
| `runtime.llm.loading_weights` | HF load / vLLM init |
| `runtime.llm.ready` | Health check passed; `models` in payload |
| `runtime.llm.stopping` | Shutdown requested |
| `runtime.llm.stopped` | GPU released |
| `runtime.llm.error` | `message`, optional `recoverable` |
| `runtime.model.download.progress` | `bytes`, `total`, `variantId` |

**Training**

| `type` | Meaning |
|--------|---------|
| `train.preparing` | Stopping `llm`, validating dataset export |
| `train.container.started` | Train profile running |
| `train.log` | `line` (throttled) |
| `train.progress` | `epoch`, `step`, `loss?` |
| `train.completed` | `artifactPath` |
| `train.failed` | `message` |

**Ingest jobs**

| `type` | Meaning |
|--------|---------|
| `ingest.job.queued` | `jobId`, `datasetId` |
| `ingest.job.progress` | `phase`: extract \| chunk \| embed \| upsert, `percent?` |
| `ingest.job.done` | `chunkCount` |
| `ingest.job.failed` | `message` |

**System**

| `type` | Meaning |
|--------|---------|
| `system.compose.degraded` | Docker unreachable from API |
| `system.status.snapshot` | Periodic optional mirror of `GET /runtime/status` |

## UI patterns

| Surface | Behavior |
|---------|----------|
| **Runtime settings** | Start/Stop/Restart buttons disabled while `operationId` in flight; progress bars on download/load |
| **Header / shell** | Small **runtime pill** (running / stopped / busy) fed by WS |
| **Grow brain** | Step banners show ingest/train progress without polling |
| **Chat** | If `llm` stopped, composer disabled + CTA “Start runtime” (triggers same API) |

Reconnect: client refetches `GET /runtime/status` and `GET /jobs?active=true`, then resubscribes WS.

## SSE vs WebSocket

| Transport | Use |
|-----------|-----|
| **SSE** | Chat completion **token stream** only |
| **WebSocket** | Runtime, downloads, ingest, train, compose operations |

## Implementation notes (Phase 1+)

- Fastify: `@fastify/websocket` on `/api/v1/ws`; single process fan-out (in-memory pub/sub v1; Redis later if multi-instance).
- **Operation registry** in API: `Map<operationId, { kind, status, logs[] }>` for replay on reconnect.
- **Security:** Validate every orchestration path against an allowlist of compose targets (`llm`, `train` profile); no user-supplied shell.

## Related

- [`api-contracts.md`](api-contracts.md) — REST + WS summary
- [`runtime-settings.md`](runtime-settings.md) — controls
- [`../docs/model-stack.md`](../docs/model-stack.md) — GPU modes