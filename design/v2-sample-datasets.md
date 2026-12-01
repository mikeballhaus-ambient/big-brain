# v2.0-A — Additional example domain knowledge datasets

**Status:** Planning stub — **not locked.**  
**Roadmap:** [`../plans/v2-roadmap.md`](../plans/v2-roadmap.md) · **v1 sample design:** [`sample-content-for-publish.md`](sample-content-for-publish.md)

## Problem

v1 seed ships **Big Brain guide** + **Sample library (books)**. That demos RAG and ingest but under-represents:

- Vertical domains (e.g. agriculture, internal ops, API docs only)
- Mixed source kinds in one dataset (file + URL + feed in one pack)
- Eval coverage (golden markers, retrieval difficulty tiers)

v2.0-A adds **optional** sample packs users can seed without hand-building corpora.

## Goals (draft)

| Goal | Notes |
|------|--------|
| **More packs** | 2+ new `fixtures/sample-packs/*` with `catalog.json` |
| **Domain variety** | At least one non-fiction vertical + one “messy real world” pack (logs, short docs) |
| **Seed integration** | Script or `seed:samples` profile selects which packs apply |
| **Docs** | Each pack README: license, refresh command, expected chunk counts |
| **Agent attach** | Sensible default attach set (guide stays; others opt-in or profile-based) |

## Non-goals (draft)

- Shipping proprietary or licensed corpora in git without clearance
- Pre-built Chroma snapshots in git (unless SC4 from sample backlog is revived deliberately)
- Auto-ingest without user approve in production flows (seeding may stay batch)

## Requirements (TBD — finalize in review)

- [ ] List of candidate domains and why each teaches the product
- [ ] Max total fixture size in repo (MB) and per-pack cap
- [ ] Whether packs are **all-on** in default seed or **menu** in UI / env (`SEED_SAMPLE_PACKS=`)
- [ ] Re-ingest / version field when pack `catalog.json` changes
- [ ] RAG eval additions in `scripts/eval/golden-questions.json`

## Open questions

1. How many packs for v2.0-A MVP — two new packs or a scalable catalog (10+)?
2. Reuse existing fixtures (`organic-farming-notes`, HTTP/API mocks) vs net-new content?
3. Should one pack stress **multi-dataset** chat (guide + domain + fiction) with eval questions?
4. Public repo only PD / self-authored text, or placeholders + `fetch:*` scripts for upstream?

## Dependencies

- `scripts/seed-sample-packs.mjs`, `fixtures/sample-packs/index.json`
- Ingest/embed stack (768-dim nomic) — re-ingest on pack update
- Optional: `design/sample-content-for-publish.md` update when defaults change

## Acceptance criteria (placeholder)

_Will be checklist items after requirements review._