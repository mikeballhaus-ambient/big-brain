# Navigation and main screens

**Guide marker:** `FIXTURE-GUIDE-NAV`

Big Brain uses a small set of routes. Everything configuration-related funnels through **Grow brain** or **Agent**.

## Primary routes

| Path | Name | Purpose |
|------|------|---------|
| `/chat` | Chat | Streaming conversation; RAG when Knowledge is on and datasets are checked (must also be attached on Agent) |
| `/agent` | Agent | System prompt, attached datasets, brain summary |
| `/datasets` | Datasets | List all knowledge collections |
| `/datasets/:id` | Dataset detail | Sources, chunk stats, ingest job history |
| `/grow/acquire` | Grow → Acquire | Add files or remote sources to a dataset |
| `/grow/ingest/:sourceId?` | Grow → Ingest | Suggest, preview, approve indexing |
| `/personality` | Personality | Personalities, Train voices (LoRA), chat style |
| `/settings/mcp` | Tools & MCP | Add/test MCP servers; global enable |
| `/configure/runtime` | Runtime (Configure) | LLM health, manifest verify, start/stop embedded model |
| `/about` | About | Version / product info |

Legacy redirects: `/companion`, `/agents` → `/agent`; `/grow/train` → `/personality`.

## Chat screen

- **Knowledge accordion** — per-tab dataset toggles + use retrieval (scope for this chat).
- **Tools accordion** — per-tab MCP server toggles (when globally enabled).
- **Message list** — streaming tokens (plain chat); with tools, final text after tool rounds.
- **Excerpts from** — dataset names that contributed chunks this turn (under the reply).
- Send is disabled until **Runtime** reports the LLM ready.
- Large RAG + MCP + history can exceed context — new chat, fewer datasets, or raise `BB_VLLM_MAX_MODEL_LEN` (see runtime guide).

## Agent screen

- **Personality** — Standard voice + trained/draft voices; Save applies voice without merging tone into base text.
- **Instructions tab** — **base instructions**, temperature, and **default tools for new chats** (MCP server ids).
- **Knowledge tab** — attach or detach datasets (brain summary + chunk counts).
- **Brain summary** — attached dataset names and aggregate chunk stats.

## Datasets screen

- Create or open a dataset.
- Each **source** is one file, URL, API snapshot, RSS feed, Git tree walk, or SQLite upload.
- Source **extract** must be `ready` before **Ingest** is available.
- Deleting a dataset drops its Chroma collection (destructive — confirm in UI).

## Grow → Acquire

Stepped flow:

1. Pick **existing dataset** or **new dataset name**.
2. Choose source type: **Files** (`.txt`, `.md`, `.pdf`, `.doc`, `.docx`), **URL**, **API**, **Feed**, **Git**, **SQLite**.
3. Wait for extract/fetch progress.
4. **Continue to ingest** when extract status is ready.

Acquire **never** writes vectors by itself.

## Grow → Ingest

1. **Suggest with model** (or defaults) — chunk strategy, sizes, overlap.
2. **Preview chunks** — read-only; no embedding yet.
3. **Approve & ingest** — creates an ingest job; embeds and upserts into the dataset’s Chroma collection.

**Re-ingest:** dataset detail **Re-ingest** on indexed sources, or **Grow → Ingest → Already indexed** → preview → **Re-ingest now**. Re-embeds current extract text; replace vectors for that `sourceId` only. After editing fixture files in git, **re-upload or refresh extract** then re-ingest.

## Personality screen

- **Voices** — `description` = tone; activate or train.
- **Train** — Prepare → Train → Install → Use on Agent.
- **Use default** on Agent activates **Standard** voice; base instructions stay on Instructions tab.

## Configure → Runtime

- Shows Chroma and LLM reachability from the API’s perspective.
- **Verify manifest** — checks configured model ids against disk/cache.
- **Start LLM** — brings up or warms the inference container; first start can take several minutes.