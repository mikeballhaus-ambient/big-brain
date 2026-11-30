# FAQ and glossary

**Guide marker:** `FIXTURE-GUIDE-FAQ`

## Frequently asked questions

**What is a dataset?**  
A named bucket of knowledge — e.g. “Big Brain guide” or “Sample library (books)”. It has many **sources** and one Chroma **collection**.

**What is a source?**  
One file, URL, API config, feed, git repo snapshot, or SQLite upload inside a dataset.

**What does “ingested” mean?**  
Extract was chunked, embedded, and stored in Chroma. UI shows chunk counts; ingest job status `done`.

**Can I attach more than one dataset?**  
Yes (**compound brain**). At chat time, only datasets **attached on Agent** and **checked in Chat → Knowledge** are queried; hits merge by global top-k score.

**Does adding a new PDF remove my old notes?**  
No. New sources append. Delete/remove is explicit.

**Why can’t I send chat?**  
Runtime LLM not ready. Open **Settings → Runtime** and start/wait for the model.

**Why are sources “needs review” with no chunks?**  
Often a migration/job mismatch. API repair on boot + `npm run data:cleanup-orphans` may help; re-ingest if needed.

**Personality vs Train voice?**  
Voice **description** = prompt tone. Train = LoRA adapter on the base model.

**Base instructions vs voice?**  
Base = global policy on Agent → Instructions. Voice description = tone (Standard, Storyteller, …).

**Can I add PDFs?**  
Yes — **Grow → Acquire → Files** (`.pdf` shipped). Scanned/image-only PDFs may extract empty. For step-by-step: see **`guide/acquire-sources.md`** → marker **`FIXTURE-GUIDE-PDF-STEPS`** (numbered checklist). Do not use Git **`GIT_SNAPSHOT_MAX_BYTES`** advice for PDF uploads.

**MCP vs RAG?**  
RAG = indexed datasets. MCP = live tools (time, data folder, SQLite, fetch). Both can run in one chat turn.

**Where is npm run from?**  
Only the **`big-brain/`** repo root inside the dev container — not parent `LLM_Workspace`.

**How do I reset demo data?**  
Delete `data/` or datasets in UI; `npm run dev` auto-seeds when no datasets remain.

## Glossary

| Term | Meaning |
|------|---------|
| **RAG** | Retrieval-augmented generation — inject relevant chunks into the prompt |
| **Acquire** | Import/fetch raw content |
| **Ingest** | Chunk, embed, index |
| **Chroma** | Vector database used in v1 |
| **Parse profile** | Chunking settings (strategy, sizes, overlap) |
| **Agent** | Singleton config: base instructions, attached datasets, default MCP ids |
| **Standard voice** | Seeded default personality (plain tone) |
| **Base instructions** | Global system policy — not the dramatic/neutral voice text |
| **MCP** | Model Context Protocol tools invoked by the API in chat |
| **Embedded LLM** | **`llm-chat`** (chat) + **`llm-embed`** (RAG vectors), OpenAI `/v1` |
| **LoRA** | Low-rank adapter fine-tune for voice/style |
| **SSRF** | Server-side request forgery — blocked by URL rules |
| **Dev Container** | Required Linux dev environment for npm/tests |

## Eval markers (for testers)

| Marker | Topic |
|--------|-------|
| `FIXTURE-OVERVIEW-01` | Overview |
| `FIXTURE-GUIDE-INGEST` / `FIXTURE-INGEST-02` | Ingest (`guide/ingest-and-chunking.md`) |
| `FIXTURE-COMPANION-03` | Companion attach |
| `FIXTURE-TROUBLESHOOT-3n7q` | Troubleshooting |
| `FIXTURE-TXT-04` | Short-line checklist |
| `FIXTURE-GUIDE-PDF-STEPS` | Numbered acquire + ingest PDF/file checklist |
| `FIXTURE-GUIDE-*` | This expanded guide |