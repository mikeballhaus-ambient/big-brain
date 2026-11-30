# Configuration journey — stepped “grow the brain”

**North star:** Every configuration flow is **stepped**, **additive**, and **reversible where possible**. Adding knowledge **never replaces** prior indexed data unless the user explicitly removes a dataset, source, or collection.

The user always moves through the same **three pillars** (with sub-steps):

```text
1. ACQUIRE  → get raw material (file, URL; **roadmap:** multi-file **SQLite** + joins, **REST API** — [`../plans/acquire-sources-roadmap.md`](../plans/acquire-sources-roadmap.md))
2. INGEST   → parse, preview, approve → RAG (Chroma)
3. TRAIN    → optional (Configure → Personality; not a Grow wizard step)
         ↘ attach to agent at any time — compound with existing datasets
```

## Mental model: Brain = Agent + many Datasets

| Concept | Meaning |
|---------|---------|
| **Dataset** | One logical body of knowledge (e.g. “Company HR policies”, “NFL rules 2025”) |
| **Source** | One file or URL inside a dataset (many sources per dataset OK) |
| **Big brain** | **Agent** with `datasetIds[]` — **retrieval unions all attached datasets** |
| **Add new data** | New source in existing dataset **or** new dataset **plus** keep old datasets on agent |

**Rule:** Ingest commits **append** chunks (per source/dataset). Detach or delete is explicit—not a side effect of “add another PDF.”

```mermaid
flowchart TB
  subgraph pillar1 [1 Acquire]
    A1[Pick dataset or create new]
    A2[File or URL]
    A3[Fetch / extract preview]
  end
  subgraph pillar2 [2 Ingest RAG]
    B1[Parse assist suggest]
    B2[Preview chunks]
    B3[Approve and embed]
  end
  subgraph pillar3 [3 Train optional]
    C1[Export SFT traces]
    C2[Run train profile]
    C3[Import GGUF restart llm]
  end
  subgraph compound [Compound brain]
    D1[Attach dataset to agent]
    D2[Chat uses all datasets]
  end
  A1 --> A2 --> A3 --> B1 --> B2 --> B3
  B3 --> D1 --> D2
  D2 -.->|style only| C1 --> C2 --> C3
  C3 -.-> D2
```

## Entry points (all land on the same steps)

| User intent | Start | After success |
|-------------|-------|---------------|
| “I have a new PDF” | **Grow brain** → Add knowledge | Same agent, +chunks in dataset |
| “New topic area” | Create **dataset** → Acquire → Ingest | **Attach** dataset to agent (keep old IDs) |
| “Tune how it talks” | Agent → **Train behavior** (pillar 3) | GGUF swap; **RAG unchanged** |
| First-time setup | **Onboarding wizard** (all 3 pillars skimmed) | Default agent + first dataset |

**Primary nav CTA:** **Grow brain** (not “Train”) — opens stepped flow starting at Acquire.

---

## Pillar 1 — Acquire (get data)

| Step | Name | User sees | System |
|------|------|-----------|--------|
| 1.1 | **Where does this live?** | “Add to existing dataset” vs “New dataset name” | Create dataset row if new |
| 1.2 | **How do you have it?** | File \| URL \| *(planned)* **Database files** \| **API endpoint** | Multi SQLite uploads; join review; API SSRF |
| 1.3 | **Fetch / read** | Progress, stats (pages, chars) | Deterministic extract → raw artifact |
| 1.4 | **Confirm source** | Summary; “Continue to ingest” | Source row `extractStatus: ready` |

Does **not** write vectors.

Detail: continues in [`ingestion-wizard.md`](ingestion-wizard.md) from step 3 (parse assist).

---

## Pillar 2 — Ingest (RAG)

| Step | Name | User sees | System |
|------|------|-----------|--------|
| 2.1 | **Parse assist** | Suggest + overrides | LLM → `ParseProfile` JSON |
| 2.2 | **Preview** | Sample chunks | No embed |
| 2.3 | **Approve & index** | Job progress | Embed → **upsert** Chroma collection for **this dataset only** |
| 2.4 | **Attach to brain** | Checkbox: agents to attach (default: all current agents or “primary”) | Append `datasetId` to `agent.datasetIds` **without removing others** |
| 2.5 | **Done** | “Brain now includes: …” list datasets + chunk totals | Status `ready`; chat can use new + old |

### Compound behavior (critical)

| Action | Prior chunks in other datasets | Prior chunks in same dataset |
|--------|--------------------------------|------------------------------|
| Add new source + ingest | **Still indexed** | **Appended** (new `sourceId` metadata) |
| New dataset + attach agent | **Still indexed** | N/A (new collection) |
| Re-ingest same source (new parse version) | Unchanged | **Replace** chunks for that `sourceId` only (versioned job) |
| Remove source | Unchanged | Delete chunks with that `sourceId` |
| Detach dataset from agent | Still in Chroma; not queried | — |
| Delete dataset | — | Collection dropped (destructive confirm) |

**UI copy:** “Adding this does not remove your existing knowledge.”

---

## Pillar 3 — Train (behavior, optional)

**Not required** for the agent to know new facts—that is **Pillar 2**. Training adjusts **how** the model answers (tone, citation habit) on top of RAG.

| Step | Name | User sees | System |
|------|------|-----------|--------|
| 3.1 | **Do you need this?** | Explain RAG vs behavior; “Skip” OK | — |
| 3.2 | **Collect examples** | From chats, curated JSONL, or gold rows | Write `data/training/exports/...` |
| 3.3 | **Run training** | Link/run `docker compose --profile train` | WSL; see [`training-and-fine-tune.md`](../docs/training-and-fine-tune.md) |
| 3.4 | **Import weights** | Pick new GGUF; restart `llm` | Runtime settings |
| 3.5 | **Verify** | Short chat test; old datasets still attached | RAG unchanged |

Training **never** deletes Chroma data.

---

## Onboarding wizard (first run)

| Step | Pillar | Outcome |
|------|--------|---------|
| Welcome | — | Explain Acquire → Ingest → optional Train |
| Runtime ready | — | Docker stack green |
| Create **Agent** profile | Compound | Empty `datasetIds` |
| First **Acquire + Ingest** | 1 + 2 | One dataset attached |
| Optional **Train** skip | 3 | — |
| Chat | — | Land in `/chat` |

---

## Stepped UI pattern (PrimeVue)

- **`Steps`** component per pillar; persist progress in route/query (`?pillar=ingest&step=2`)
- **Back** allowed until Approve (2.3) — then job is async
- **Grow brain** FAB / sidebar always available mid-chat
- **Brain summary** panel on agent edit: datasets list, last ingest, total chunks, “Add knowledge”

---

## API implications (stub)

| Endpoint | Step |
|----------|------|
| `POST /datasets`, `POST .../sources` | 1.x |
| `POST .../suggest`, `.../preview`, `.../commit` | 2.1–2.3 |
| `PATCH /agents/:id` `{ addDatasetIds }` | 2.4 additive patch |
| `POST /training/exports`, docs for train profile | 3.x |

`PATCH /agents/:id` must support **`addDatasetIds`** and **`removeDatasetIds`** explicitly—never “replace all” without confirmation.

---

## MVP phasing

| Phase | Steps shipped |
|-------|----------------|
| P1 | Onboarding skim; Acquire 1.1–1.3 file only; Ingest 2.1–2.5 single dataset |
| P2 | URL acquire; multi-dataset attach; brain summary |
| P3 | Train pillar UI + compose profile |
| P4 | Re-ingest version replace; detach/delete with confirm |

---

## Related docs

- [`ingestion-wizard.md`](ingestion-wizard.md) — Pillar 2 detail
- [`screens-and-routes.md`](screens-and-routes.md) — routes
- [`../docs/data-model.md`](../docs/data-model.md) — entities
- [`../docs/training-and-fine-tune.md`](../docs/training-and-fine-tune.md) — Pillar 3