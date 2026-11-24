# Chat and RAG

## Modes

| Mode | Retrieval | When |
|------|-----------|------|
| **Plain chat** | None | Agent has zero datasets or user toggles RAG off |
| **RAG chat** | Top-k per attached dataset | Default when `datasetIds.length > 0` |

## Message assembly

1. **System** — agent `systemPrompt` + grounding rules (only use retrieved excerpts; cite source labels).
2. **Context block** — formatted hits (dataset name, source filename/URL, section if present).
3. **History** — last N turns (configurable window).
4. **User** — current message.

Pattern aligns with [`rag-lora-expert-track/shared/rag_prompt.ts`](../../llm-playground/spikes/rag-lora-expert-track/shared/rag_prompt.ts); generalize metadata fields for arbitrary corpora.

## Multi-dataset retrieval

**v1 approach:** query each dataset collection with same embedding; merge by score; cap total hits at `ragTopK`.

**Metadata on each chunk:**

- `datasetId`, `sourceId`
- `title`, `section` (optional)
- `sourceKind`: `file` \| `url`
- `sourceLabel`: filename or URL

## Streaming

- API: `POST /chat/stream` (SSE)
- Web: render tokens; show **Sources** panel from final `ragHits` payload (or parallel metadata event)

## LLM calls (embedded)

- **api** → `http://llm:8081/v1` inside compose (see [`inference-runtime.md`](inference-runtime.md))
- OpenAI-compatible chat + embeddings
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