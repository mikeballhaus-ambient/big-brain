# Ingest pipeline (fixture)

**Fixture id:** `FIXTURE-INGEST-02`

This document describes the **ingest path** used in Big Brain v1. For the long-form manual, see **`guide/ingest-and-chunking.md`** in the same dataset.

## Stages

1. **Extract** — completed in Acquire: `.txt` / `.md`, URL HTML, API JSON, feed entries, git files, SQLite tables → plain text artifact on disk.
2. **Suggest** — model or heuristics propose a **parse profile** (chunk strategy, `maxChars`, `overlapChars`).
3. **Preview** — render sample chunks; **no embedding**, no Chroma writes.
4. **Commit** — user **Approve & ingest** → embed chunks via `/v1/embeddings` → upsert into the dataset’s Chroma collection.

Re-ingest after changing chunking settings **replaces vectors for that source id** only. Other sources and datasets stay as-is.

## Ingest jobs

SQLite tracks each job: running, done, failed. The UI and dataset detail pages surface chunk totals. On API startup, repair logic may reconcile job state with Chroma when migrations left stale rows.

## User approval (non-negotiable)

The ingestion copilot may suggest settings, but **must not** write vectors until the user approves. This matches `design/ingestion-wizard.md` and portfolio trust goals.

## Wiring to chat

Ingest alone does not enable RAG until the dataset is **attached** on the Agent. Attachment is additive.

## Failure modes

| Symptom | Likely cause |
|---------|----------------|
| Preview empty | Extract failed or zero-length text |
| Commit fails | LLM down (embeddings), Chroma down |
| Chunks in DB UI missing | Job/metadata drift — orphan cleanup or re-ingest |

## Automation keywords

Golden eval and fixtures reference: **ingest**, **Chroma**, **preview**, **commit**, **dataset**, **Brain**. Checklist fixture `FIXTURE-TXT-04` line 003: confirm commit writes vectors.