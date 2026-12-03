# ECAN episodic snapshot (P3 commit in-band)

**Purpose:** When **ECAN reference** is on, the agent appends a short **episodic snapshot** on the **same** chat completion as the user-visible reply. The host strips it from the UI, stores it on the OWM checkpoint, and **replays** it on the next turn’s OWM projection—**no second LLM call**.

## Flow

```mermaid
sequenceDiagram
  participant User
  participant API
  participant LLM
  participant OWM as OWM SQLite

  User->>API: chat/stream
  API->>LLM: one completion (answer + turn-memory markers)
  LLM-->>API: full text
  API->>User: stream public prefix only
  API->>OWM: checkpoint.episodicSnapshot (parsed)
```

## Rules

| Topic | Behavior |
|-------|----------|
| **When** | `BB_ECAN_REFERENCE=1` and tab has `ecanSessionId` |
| **Author** | **In-band** model block (`model_hypothesis`). **Fallback:** host **compact** orchestrator summary (~300–500 chars gist + tool/RAG lines), never full public reply in `episodicSnapshot`. Full reply kept on checkpoint as `assistantPublicText` for baseline math only. |
| **Tool truth** | `toolNamesUsed` / successful MCP activity is **ground truth**. In-band episodic that claims tools when **none** ran is reconciled at commit and on OWM projection (`reconcileMemoryBodyWithToolNames`). |
| **Engineer UI** | Assistant footer **Show episodic (OWM)** on `owmCommit.episodicSnapshotText`. |
| **Format** | Model-facing markers `---TURN_MEMORY_START---` … `---TURN_MEMORY_END---` (plain-language sys prompt; legacy `---ECAN_EPISODIC---` still parsed) |
| **Projection** | Prior `episodicSnapshot` bullets in OWM block |
| **NCP-E** | Single forward pass per reply round (+ tools / P0 as before) |
| **Cost** | Snapshot tokens are **output** on the same turn only (no duplicate completion) |

## Code

- `formatEcanEpisodicTurnInstruction()` — system prompt tail
- `resolveEpisodicSnapshotFromTurn()` — parse + fallback
- `publicAssistantPrefixWhileStreaming()` — SSE strip

## References

- [`ecan-offloaded-cognition-ux.md`](ecan-offloaded-cognition-ux.md)
- Framework CCP: render (public) + commit (snapshot block)