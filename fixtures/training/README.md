# Voice training fixtures (repo)

| File | Use |
|------|-----|
| `storyteller-seed.jsonl` | Example SFT rows for **Storyteller** — plain answers for guide/troubleshooting; dramatic only for book RAG. |

When you create a Train voice from the **Storyteller** preset, `npm run seed:samples` copies this file into that voice’s `exports/` (if empty).

Curate more rows before Prepare → Train; keep non-book turns **undramatic**.