# Chat, RAG, and the agent

**Guide marker:** `FIXTURE-GUIDE-RAG`

Legacy FAQ marker: `FIXTURE-COMPANION-03`.

## Agent model (v1)

- **One primary agent** profile (singleton): **base instructions**, attached datasets, RAG top-k, temperature, default MCP servers.
- **Personality / voice** is separate: tone lives in each voice’s **description**; **Standard** is the seeded default (plain tone). **Base instructions** are global policy (RAG/MCP, honesty) — not the cold neutral voice text.

## When RAG runs

| Condition | Behavior |
|-----------|----------|
| Chat **Knowledge** on and at least one dataset checked | Embed query → retrieve across those datasets → merge **global top-k** |
| Knowledge off or no datasets checked | Plain chat (model + system only) |

**Agent → Knowledge** controls which datasets the agent *may* use; the **Chat Knowledge accordion** controls which are queried **this tab / this turn**.

## Multi-dataset retrieval

1. Embed the user message **once**.
2. Query each **enabled** dataset’s Chroma collection (up to `ragTopK` candidates each).
3. Merge by similarity and keep the **global** top-`ragTopK` (not a forced quota per dataset).
4. For **product / how-to questions** (acquire, ingest, PDF, datasets, etc.), prefer **Big Brain guide** (and troubleshooting) hits over fiction corpora when both are enabled.
5. Inject excerpts + grounding rules into the system prompt.

**Compound brain:** Multiple datasets can attach; answers should respect which excerpts actually scored into the prompt.

## “Excerpts from” in chat

After an assistant reply, chat may show **Excerpts from: …** with **dataset names** that contributed at least one chunk in that turn’s merged top-k — not every dataset you checked, and not proof the model quoted every listed corpus.

## Message assembly (conceptual order)

1. **System** — base instructions + voice description (if active) + RAG grounding + excerpt block + MCP tool list (if tools on).
2. **Chat history**
3. **User** message

For **how-to questions** about the app (including **PDF acquire + ingest**), the agent should use a **numbered checklist** with UI paths (Grow → Acquire, Grow → Ingest, Agent → Knowledge, Chat → Knowledge). Copy steps from **`FIXTURE-GUIDE-PDF-STEPS`** in `guide/acquire-sources.md` when the question is about files or PDFs — not prose-only answers and never Git snapshot byte limits for file upload.

## Streaming

- **Plain chat:** SSE token streaming from vLLM.
- **Chat with MCP tools:** tool loop uses batched LLM calls; final text may appear in chunks after tools finish.

## MCP

See **`guide/mcp-and-tools.md`**. Tools are configured under **Tools & MCP** and toggled per chat tab.

## Detach vs delete

| Action | Effect on chat | Effect on storage |
|--------|----------------|------------------|
| **Detach** dataset from agent | Not in default attach set | Chroma collection remains |
| **Delete** dataset | Removed from UI | Collection dropped; sources gone |

## Grounding failures

- Confirm datasets are **attached** on Agent and **enabled** in Chat Knowledge.
- Confirm sources are **indexed** (chunk count > 0).
- Restart **API** after upgrades.
- Runtime LLM must be **ready**.

## Storyteller and tone

**Storyteller** description: dramatic for **book** RAG; plain for guide, troubleshooting, and product questions. **Standard** voice: neutral tone for general chat.

## Plain chat use cases

- Brainstorming without retrieval noise.
- Runtime up but no indexed data.
- Model behavior tests before ingest.