# Big Brain — getting started

**Guide marker:** `FIXTURE-GUIDE-START`

## What Big Brain is

Big Brain is a **companion application** you run on your own machine (Docker on WSL2). You **chat** with an agent and **grow** what it knows by adding **datasets** — collections of files, URLs, and other sources — then **ingesting** them into a vector index for **RAG** (retrieval-augmented generation).

You do **not** need to fine-tune a model to get value. Most users live in **Acquire → Ingest → Chat** with datasets attached to the agent.

## The three pillars

| Pillar | What you do | Outcome |
|--------|-------------|---------|
| **1. Acquire** | Upload files (incl. PDF/Word) or register URLs, APIs, feeds, GitHub trees, SQLite dumps | Raw material stored; text extracted to disk |
| **2. Ingest** | Suggest chunking, preview chunks, **Approve & ingest** | Vectors in Chroma; searchable in chat |
| **3. Train** (optional) | Personality prompts and/or LoRA voice training | How the agent *sounds* — RAG knowledge stays separate |

**Compound brain rule:** Adding a new dataset or source **does not remove** what you already indexed. Detach or delete is always explicit.

## First session checklist

1. Open the repo in a **Dev Container** (Cursor: *Reopen in Container*).
2. Copy env if needed: `cp -n runtime/compose/.env.example runtime/compose/.env`
3. Run `npm run dev` — Docker brings up **Chroma** and **LLM**; Node runs **API** (`:4101`) and **Vite** (`:5174`).
4. In the browser use **http://localhost:5174** (not raw `:4101`) so `/api` proxies correctly.
5. **Settings → Runtime** — wait until the LLM is **ready** (first boot may download weights).
6. On a **fresh** workspace, sample content auto-seeds: **Big Brain guide**, **Sample library (books)**, **Standard** + **Storyteller** voices, default **MCP** presets. Otherwise run `npm run seed:samples`.
7. Open **Chat** — enable Knowledge (guide) and optional Tools; ask a book question or a product question (marker `FIXTURE-TROUBLESHOOT-3n7q`).
8. Optional on 16 GB GPU: set `BB_VLLM_MAX_MODEL_LEN=8192` in `runtime/compose/.env` and restart LLM if chat hits context errors.

## URLs and ports (development)

| Service | URL | Notes |
|---------|-----|-------|
| Web UI | `http://localhost:5174` | Primary dev entry |
| API | `http://localhost:4101` | Restart after API code changes |
| Chroma | Docker internal `:8000` | Not exposed to browser |
| LLM | Docker internal `:8081/v1` | OpenAI-compatible |

## Prod-like smoke test

`npm run docker:up` → **http://localhost:4100** (nginx + built web). Can run alongside dev.

## Where data lives

Everything user-specific is under **`data/`** (gitignored): SQLite metadata, upload blobs, Chroma persistence, model weights, voice exports. Deleting `data/` is a clean slate; re-run `npm run dev` to auto-seed again if empty.

## Storyteller sample personality

The bundled **Storyteller** preset is **dramatic when discussing the sample books** and **plain** when answering questions about Big Brain, ingest, runtime, or troubleshooting — so demos feel natural in both modes.