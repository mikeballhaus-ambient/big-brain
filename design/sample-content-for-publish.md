# Sample content for public repo

Clones get a **simple demo**:

1. **Sample library (books)** — one dataset, **two file sources** (public-domain novels).
2. **Big Brain guide** — one dataset with product / troubleshooting docs (how the app works).
3. **Storyteller** — one personality preset: **dramatic only for book discussion**; **plain** for Big Brain guide, troubleshooting, and general chat. Training examples: `fixtures/training/storyteller-seed.jsonl`.

User data stays in `data/` (gitignored). Fixture text lives under `fixtures/`. Apply with:

```bash
npm run dev
```

On a **fresh** workspace (no datasets), dev auto-runs sample seeding in the background (datasets + ingest + Storyteller). Disable with `DEV_AUTO_SEED_SAMPLES=0`. Re-apply anytime: `npm run seed:samples`.

## Books

| Source | File |
|--------|------|
| *A Christmas Carol* | `fixtures/books/a-christmas-carol.txt` |
| *Frankenstein* | `fixtures/books/frankenstein.txt` |

Texts were produced from [Standard Ebooks](https://standardebooks.org/) HTML (public-domain literature). Refresh with `npm run fetch:sample-books` when upstream changes. See `fixtures/books/README.md`.

## Big Brain guide

Markdown fixtures under `fixtures/knowledge/` — **`guide/`** (10 chapters: start, navigation, acquire, ingest, RAG, architecture, runtime, train, security, FAQ), plus **`README.md`**, overview, **`ingest-pipeline.md`**, companion, **`troubleshooting.md`**, checklist (**17** files in `big-brain-guide/catalog.json`).

## Storyteller vs Train

- **Storyteller** — prompt preset on the Agent (`fixtures/personalities/presets.json`). **Tone switch:** novels = dramatic; guide / app / small talk = neutral. No LoRA in git.
- **Train** — optional: seed creates a draft **Storyteller** voice with `storyteller-seed.jsonl` in exports (same plain-vs-dramatic rule in example rows).

## Seed behavior

`npm run seed:samples` creates both datasets, ingests all sources, **attaches both** to the Agent, applies **Storyteller**.

Orphans: `npm run data:cleanup-orphans`.

## Clean slate

Delete local data or datasets in UI, then `npm run seed:samples` again.