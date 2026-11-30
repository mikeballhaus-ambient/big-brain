# Compound knowledge (“big brain”)

How the product **keeps previous data** while **adding** new data.

## Principle

1. **Knowledge lives in datasets** (Chroma collections), not in model weights (v1).
2. **Agents query all attached datasets** each turn (merge/rank by score).
3. **Adding** sources or datasets is **additive**; **removing** is explicit and confirmed.

## Agent ↔ dataset

```
Agent "Companion"
  datasetIds: [hr-2024, nfl-rules, client-acme]   // grows over time

Chat query → embed → query collection hr-2024
                      query collection nfl-rules
                      query collection client-acme
                    → merge top-k → RAG prompt
```

Attaching dataset **C** does not re-index **A** or **B**. No “retrain brain” step required.

## Dataset ↔ sources

- One dataset, many sources (files/URLs).
- Each ingest job tags chunks with `sourceId`, `datasetId`.
- **Delete source** → delete vectors where `sourceId` matches (scoped).
- **New source** → new vectors only; existing sources unchanged.

## Re-ingest and parse profile changes

| Event | Behavior |
|-------|----------|
| User changes parse profile and **re-ingest source X** | Replace chunks for **X** only; bump `parseProfileVersion` |
| User adds source Y to same dataset | Append; **X** unchanged |
| User creates new dataset Z and attaches to agent | **A, B, …** still on agent and in Chroma |

## UI guarantees (copy)

- Step 2.4 / agent attach: “**Your existing knowledge stays available.**”
- Dataset delete: type dataset name to confirm.
- Agent detach: “This knowledge remains stored; the agent will stop using it until re-attached.”

## Limits (v1)

- No automatic dedup across datasets (same PDF in two datasets = two indexes unless user avoids it).
- No cross-dataset merge into one collection (simplicity; union at query time).

## Chat behavior

- System prompt: use excerpts; cite dataset/source labels.
- Optional debug: show which datasets contributed hits.

## Future

- Dataset groups / labels for UI (“Personal”, “Work”)
- Weighted retrieval per dataset
- Eval: “after add, still answers from dataset A” regression tests