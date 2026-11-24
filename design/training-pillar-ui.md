# Training pillar UI (Pillar 3)

Part of [`configuration-journey.md`](configuration-journey.md). **Optional** — reachable from Grow brain step 3 or Agent detail → **Behavior tuning**.

## Screen sections

### Explainer (required)

| Block | Copy intent |
|-------|-------------|
| Facts | “New documents are learned through **Ingest (RAG)**.” |
| Style | “Training changes **how** the model writes, not what’s in Chroma.” |
| Platform | “Runs in **Docker train profile** on WSL — not in the browser.” |

### Step 3.2 — Examples

- Export from selected chat sessions (checkboxes)
- Or upload / paste curated JSONL
- Link to format doc (SFT messages with RAG system block)

### Step 3.3 — Run training

- Show command: `docker compose -f runtime/compose/compose.yml --profile train run train ...`
- Or **Copy script** button (`scripts/train-export.sh` future)
- Progress: read log file tail or job status endpoint (Phase 4)

### Step 3.4 — Import GGUF

- File picker → `data/models/` volume path
- **Restart LLM** service
- Reminder: **datasets unchanged**

### Step 3.5 — Smoke questions

- 2–3 suggested prompts from attached datasets

## Empty state

“No behavior tuning configured. **Your indexed knowledge is already in use.**”