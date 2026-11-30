# Personality, voices, and Train

**Guide marker:** `FIXTURE-GUIDE-TRAIN`

## Two layers: base vs voice

| Piece | Where it lives | Purpose |
|-------|----------------|---------|
| **Base instructions** | Agent → Instructions tab; `companion.systemPrompt` | Global policy: RAG/MCP, honesty, how-to formatting — **not** dramatic vs neutral tone |
| **Voice / personality** | Voice `description`; active voice id | Tone and style (Standard = plain neutral; Storyteller = dramatic for books) |

At chat time the API builds: **base + voice description** (+ RAG/MCP blocks). Do not store personality only in base instructions — that fights non-default voices.

## Default Standard voice

A seeded **Standard** voice holds the neutral assistant tone. **Use default** / **Standard voice** on Agent activates it (prompt-only). It is not deleted in the UI.

## Two ways to change “how it talks”

| Mechanism | Speed | Knowledge (RAG) |
|-----------|-------|-----------------|
| **Voice description** (prompt) | Instant | Unchanged — Chroma unchanged |
| **Train (LoRA voice)** | GPU + Docker train job | Unchanged — adapter affects style, not vectors |

## Personality screen

- Create/edit voices; **description** is the tone source.
- **Storyteller** preset: dramatic for literature datasets; plain for product docs.
- Train tab: Prepare → Train → Install → **Use** (loads weights) or **Activate** (prompt-only).

## Train voice workflow

1. **Create** — name.
2. **Describe** — style text (`improve-description` optional).
3. **Examples / generate dataset** — JSONL under `data/.../voices/{id}/exports/`.
4. **Prepare** — merge training bundle.
5. **Train** — Docker train profile.
6. **Install** — merge for vLLM adapter mode.
7. **Use in chat** — Agent personality dropdown + Save; base instructions stay on Instructions tab.

**Use default** switches back to **Standard** voice; base instructions are not overwritten with old “neutral default” paragraph.

## Agent screen (personality dropdown)

- **Standard voice** + any activated or trained voices.
- **Save** applies `use` / `use-default` / `activate` and persists base instructions separately.

## Shipped training seed

`fixtures/training/storyteller-seed.jsonl` — mixed plain and dramatic rows. `npm run seed:samples` can load **Storyteller**.

## When Train is overkill

- Most demos: **Standard** or **Storyteller** description + RAG is enough.
- Train when you want a consistent **habit** across many turns without a long description each time.

## API surface (voices)

`/api/v1/voices` — create, patch, improve-description, generate-dataset, examples, prepare, train, install, activate, use, **use-default** (→ Standard), cancel-job.

## GPU detection

UI may probe Docker GPU for train jobs; dev containers may not show `nvidia-smi` on the host even when train containers have GPU.