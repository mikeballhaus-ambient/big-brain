# OWM — storage and transport options

**Status:** Supplement — catalog also summarized in **whitepaper §5.4**. No implementation choice.

**OWM** (*Offloaded Working Memory*) lives on plane **P3 Episodic** in **SPINE**. This document lists **known and invented** ways to persist checkpoints, todos, and ledgers. Products may combine options **E (hybrid)** is a common pattern.

---

## Selection criteria (for future engineering)

When an implementation phase begins, score backends against:

| Criterion | Question |
|-----------|----------|
| **Trust boundary** | Who is allowed to write checkpoints (agent, user, orchestrator only)? |
| **Scope** | Agent id, session, thread, project, user |
| **Durability** | Survive restart? Survive reinstall with migration? |
| **Consistency** | Read-your-writes across CCP compile → execute → commit |
| **Audit** | Plane manifest / compliance export |
| **Portability** | Swap host product without losing OWM schema |
| **Latency** | Local disk vs MCP round-trip |
| **Privacy** | Plaintext vs user-held encryption |

---

## Catalog

### A — Host orchestrator API (first-party store)

**Shape:** REST or internal module; SQLite/Postgres/LevelDB; tables `checkpoints`, `todos`, `ledger_events`.

| Pros | Cons |
|------|------|
| Central SSRF and auth policy | Vendor lock-in to that API |
| Easy correlation with sessions | Agents on other hosts need sync |

**Fit:** Embedded companions (single API owns chat + ingest).

---

### B — MCP neural-memory server

**Shape:** MCP tools such as:

- `memory_checkpoint_get` / `memory_checkpoint_put`
- `memory_todo_list` / `memory_todo_mutate`
- `memory_ledger_append`

| Pros | Cons |
|------|------|
| Standard wire for P2; third-party memory products | Latency; server lifecycle |
| User swappable “memory provider” | Schema negotiation across servers |

**Fit:** Ecosystem play; optional MCP memory addon beside host API.

**Invented extension:** **Neural-memory MCP profile** (future spec under `design/ecan/`) defining required tool schemas and scope headers.

---

### C — Filesystem artifact tree

**Shape:** e.g. `data/owm/{agentId}/{sessionId}/cp-{seq}.json`, manifest index.

| Pros | Cons |
|------|------|
| Human-readable; git backup | Locking; corruption if concurrent writes |
| Zero extra services | Large rollups need compaction jobs |

**Fit:** Dev containers, power-user exports, research repro.

---

### D — Embedded key-value (Redis, NATS KV, …)

**Shape:** TTL keys for ephemeral sessions; optional snapshot to disk.

| Pros | Cons |
|------|------|
| Fast; horizontal scale | Durability and GDPR retention |
| Good for todo hot path | Not ideal sole ledger without AOF |

**Fit:** High churn sessions; pair with A or C for durability.

---

### E — Hybrid API canonical + MCP facade

**Shape:** API is source of truth; MCP server proxies same data for tool-native agents.

| Pros | Cons |
|------|------|
| One schema; two access paths | Must prevent drift / cache staleness |

**Fit:** Products that need both first-party UX and MCP tool access.

---

### F — Vector-indexed episodic recall

**Shape:** Embed checkpoint summaries; retrieve top-k “where was I?” before structured load.

| Pros | Cons |
|------|------|
| Fuzzy resume after long idle | Embedding cost; must not replace ledger truth |

**Fit:** Layer **on top of** A/B/C, not alone.

---

### G — User-held encrypted vault

**Shape:** Checkpoints encrypted client-side; API sees ciphertext; decrypt only in user trust zone.

| Pros | Cons |
|------|------|
| Strong privacy story | Breaks server-side RAG joins unless pointers are public |
| | Key recovery burden |

**Fit:** Regulated domains, future client-heavy clients.

---

### H — Browser / edge local store (IndexedDB, OPFS)

**Shape:** P3 on device; sync protocol to host optional.

| Pros | Cons |
|------|------|
| Offline-first | Conflict resolution across devices |

**Fit:** Pure edge agents without always-on API.

---

### I — Event sourcing stream

**Shape:** Append-only `ledger_events`; materialized `checkpoints` as projections.

| Pros | Cons |
|------|------|
| Audit and replay for NCP | Storage growth; compaction required |

**Fit:** Compliance, debugging CCP, research.

---

## Transport: how P0/P2 reach OWM

| Path | Via |
|------|-----|
| **CCP execute** | Orchestrator reads/writes directly (A, C, D, E) |
| **MCP** | P2 tools (B, E facade) |
| **CompetenceProgram.memory** | Declarative keys; orchestrator resolves backend |

The compiler should not embed raw checkpoint bodies in P0 context when ids suffice.

---

## Invented options to evaluate later

| Idea | Sketch |
|------|--------|
| **J — Content-addressed checkpoints** | Hash-pinned blobs dedupe rollups |
| **K — CRDT todos** | Multi-device edits without locks |
| **L — P1-linked checkpoints** | Checkpoint stores only Chroma ids + decision text |
| **M — Time-decayed rollup** | Automatic summarization job shrinks tree (still OWM, not P0) |

Add rows here as design sessions produce new candidates.

---

## Non-goals for OWM storage

- Replacing **P1** ingested corpora.
- Storing full chat logs as the primary resume mechanism.
- Implicit unlimited retention without policy.

---

*Catalog v1 — extend without removing the documentation-only stance in [`README.md`](README.md).*