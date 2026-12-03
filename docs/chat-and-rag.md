# Chat and RAG

## Modes

| Mode | Retrieval | When |
|------|-----------|------|
| **Plain chat** | None | Agent has zero datasets, chat **Use retrieval** off, or no datasets selected in the chat accordion |
| **RAG chat** | Top-k per selected dataset | Chat sends explicit `datasetIds` each turn; unchecked datasets are not queried |

After each assistant reply when retrieval was on, Chat shows **Excerpts from:** below the message:

- **Hits present:** dataset names that contributed at least one chunk in the global top-k (not every dataset you checked—only those that scored high enough).
- **Zero hits:** `no chunks matched (searched …)` so you can tell RAG ran but nothing ranked in.
- **Retrieval error:** `retrieval failed (searched …)`.
- **Retrieval off** or no datasets selected: no footer (plain chat).

## Message assembly

1. **System** — agent `systemPrompt` + voice block. When retrieval is **off** for the turn, the API also swaps default base/voice copy to **tools-only** wording (`omitRetrievalKnowledgeFromSystemPrompt`) and uses MCP rules without RAG references—no “retrieved knowledge”, “excerpts”, or dataset-retrieval instructions anywhere. **RAG-specific** tail (`Retrieval enabled…`, grounding rules, excerpt block, RAG+MCP coexistence) is added only when retrieval actually runs (**Use retrieval** on and at least one dataset in scope).
2. **Context block** — formatted hits (dataset name, source filename/URL, section if present).
3. **History** — last N turns (configurable window).
4. **User** — current message.

Pattern aligns with [`rag-lora-expert-track/shared/rag_prompt.ts`](../../llm-playground/spikes/rag-lora-expert-track/shared/rag_prompt.ts); generalize metadata fields for arbitrary corpora.

## Multi-dataset retrieval

**v1 approach:** query each enabled dataset (up to `ragTopK` candidates each) with the same embedding; **merge by score**; keep the single global top-`ragTopK` (no per-dataset quota in the final cut).

**Metadata on each chunk:**

- `datasetId`, `sourceId`
- `title`, `section` (optional)
- `sourceKind`: `file` \| `url`
- `sourceLabel`: filename or URL

## Streaming

- API: `POST /chat/stream` (SSE)
- Web: render tokens; show **Sources** panel from final `ragHits` payload (or parallel metadata event)

## MCP tools (M2)

When **Tools & MCP** has enabled stdio servers, chat sends `mcpServerIds` + `useTools` with each turn. The API connects, merges tool schemas, runs a capped agent loop against vLLM, and streams `tool_call_start` / `tool_call_done` before the final assistant text.

Per-chat MCP toggles: **Tools for this chat** dropdown (IndexedDB per tab), same pattern as knowledge datasets.

**Tool schemas:** the API sends MCP tools on the OpenAI **`tools`** field; vLLM’s chat template inlines them (`<tools>…</tools>`). The system prompt adds only **behavioral** MCP rules (and Session todos `sessionId` when applicable)—not a second copy of each tool’s description.

## LLM calls (embedded)

- **api** → `http://llm-chat:8081/v1` (chat) and `http://llm-embed:8082/v1` (embeddings) inside compose (see [`inference-runtime.md`](inference-runtime.md), [`../design/embed-runtime.md`](../design/embed-runtime.md))
- OpenAI-compatible chat + embeddings (split services)
- Thinking/reasoning **off** by default for local instruct models (same extras as rag-lora track where applicable)
- Empty-content retry with higher `max_tokens` when needed

## Compound brain (required behavior)

When `agent.datasetIds = [A, B, C]`:

1. Embed user query once.
2. Query collection for **each** dataset; merge hits by score.
3. Cap at `agent.ragTopK`.
4. Include `datasetName` in source labels so the user sees **which part of the brain** answered.

Details: [`compound-knowledge.md`](compound-knowledge.md). Attach is **additive** — see [`../design/configuration-journey.md`](../design/configuration-journey.md#compound-behavior-critical).

## Future

- Tool calls (calculator, internal APIs)
- Conversation memory collection (L5.5-style) as optional second retrieval channel
- User feedback on answers → eval set