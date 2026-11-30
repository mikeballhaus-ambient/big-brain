# Companion and attached knowledge

**Fixture id:** `FIXTURE-COMPANION-03`

Full detail: **`guide/chat-rag-and-agent.md`**.

## Core rule

RAG queries only datasets that are **attached on Agent** and **checked in Chat → Knowledge** for that tab (with retrieval on). Detaching on Agent removes a dataset from the attach set but **keeps** vectors in Chroma until the dataset is deleted.

## FAQ

**What knowledge sets do you have access to?**  
Datasets **attached on Agent** that are also **enabled in Chat → Knowledge** for this tab. If nothing is attached or nothing is checked, treat as no indexed retrieval for that turn. Name the enabled dataset(s) and what they cover when known; do not mention Acquire unless the user asks how to add knowledge.

**Can knowledge compound?**  
Yes. Attach **Big Brain guide** and **Sample library (books)** together; retrieval merges globally by score. Product questions should prefer guide excerpts; fiction datasets should not dominate ingest/how-to answers.

**Does personality change what I know?**  
No. Voice **description** and LoRA change **tone**. **RAG** reads the same Chroma collections. **Base instructions** are separate from voice tone.

**What about Storyteller vs Standard?**  
**Standard** = plain neutral (default voice). **Storyteller** = dramatic for books; plain for guide and troubleshooting.

**How should how-to answers look?**  
Numbered checklist with UI paths (Grow → Acquire, etc.) when the user asks for steps — not one dense paragraph.

## Attach workflow

- Default after ingest: offer to attach to the agent.
- Agent UI: add/remove `datasetIds` explicitly.
- Detach does not delete chunks.

## Plain chat without RAG

If the agent has no attached datasets, Chat **Knowledge** is off, or no datasets are checked for the tab, chat uses the system prompt and model weights only — useful for brainstorming without irrelevant chunks.