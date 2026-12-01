# Big Brain knowledge overview

**Fixture id:** `FIXTURE-OVERVIEW-01`

Big Brain is a **companion app**: you **chat** with an agent and **grow** what it knows through **datasets** — grouped sources that you **acquire**, **ingest** into Chroma, and **attach** to the agent for **RAG**.

## How the brain grows

```text
Acquire (raw) → Ingest (approve) → Attach to agent → Chat with retrieval
```

Optional fourth path: **Train** a voice (LoRA) or edit **personality** prompts — does not replace indexed knowledge.

## Storage model

| Layer | Role |
|-------|------|
| SQLite | Datasets, sources, ingest jobs, agent, voices |
| Blob store | Uploads and extracted text under `data/blobs/` |
| Chroma | One vector collection per dataset |
| LLM service | Chat + embeddings inside Docker |

## Product principles

1. **Stepped configuration** — Acquire, Ingest, and Train are separate pillars (see guide: navigation).
2. **Compound knowledge** — Multiple datasets attach to one agent; adding data is additive.
3. **User-approved ingest** — No auto-index from model suggestions without **Approve & ingest**.
4. **Embedded stack** — Chroma + LLM + API in Compose; dev uses `npm run dev`.

## Expanded documentation in this dataset

The **Big Brain guide** sample dataset includes a full manual under `guide/`:

| Chapter | Topics |
|---------|--------|
| `getting-started.md` | First session, ports, auto-seed |
| `navigation-and-screens.md` | Routes, Chat, Agent, Grow |
| `acquire-sources.md` | Files (txt/md/pdf/Word), URL, API, feed, git, SQLite; **PDF step checklist** (`FIXTURE-GUIDE-PDF-STEPS`) |
| `ingest-and-chunking.md` | Jobs, preview, re-ingest |
| `chat-rag-and-agent.md` | Multi-dataset RAG, agent base vs voice |
| `mcp-and-tools.md` | MCP servers, pool, chat tools accordion |
| `architecture-and-storage.md` | API, SQLite, Chroma, blobs |
| `runtime-and-models.md` | LLM manifest, warmup, truncation |
| `personality-and-train.md` | Prompt vs LoRA |
| `security-and-legal.md` | SSRF, uploads |
| `faq-and-glossary.md` | Terms and common questions |

Also in this dataset: **companion attach** (`FIXTURE-COMPANION-03`), **troubleshooting** (`FIXTURE-TROUBLESHOOT-3n7q`), and **short-lines checklist** (`FIXTURE-TXT-04`). Ingest detail is in **`guide/ingest-and-chunking.md`** (`FIXTURE-GUIDE-INGEST`) and **`ingest-pipeline.md`** (end-to-end extract → commit).

## Sample library (separate dataset)

Public-domain **A Christmas Carol** and **Frankenstein** live in **Sample library (books)** — used with the **Storyteller** personality for literary Q&A.