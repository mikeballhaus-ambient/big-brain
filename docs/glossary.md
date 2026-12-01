# Glossary

| Term | Meaning |
|------|---------|
| **ECAN** | *Externalized Cognition Attention Network* — agent framework (SPINE, OWM, CCP, NCP). See [`../design/ecan/README.md`](../design/ecan/README.md). |
| **Big Brain** (product) | This companion app — **first ECAN reference implementation** and efficiency proving ground. |
| **Agent** | Chat persona with `systemPrompt` and attached **datasets** (`datasetIds[]`). |
| **Big brain** | Agent that queries **all attached datasets** each turn (compound RAG). |
| **Dataset** | Logical knowledge bucket; one Chroma **collection** per dataset. |
| **Source** | One uploaded file or fetched URL inside a dataset. |
| **Acquire** | Pillar 1: get raw bytes / HTML, extract artifact — **no vectors**. |
| **Ingest** | Pillar 2: parse, preview, approve, embed → Chroma. |
| **Train** | Pillar 3: optional behavior fine-tune — **does not** replace RAG facts. |
| **Grow brain** | Primary UX wizard (`/grow`) through pillars 1–3. |
| **Parse profile** | Chunking rules (method, overlap, web selectors). |
| **Ingestion copilot** | LLM suggests parse profile; user approves before index. |
| **Runtime** | Embedded stack: Docker services `api`, `web`, `chroma`, `llm-chat`, `llm-embed`. |
| **Compound (additive)** | New ingest **appends**; old datasets/sources stay unless deleted. |
| **Attach** | Add `datasetId` to agent **without removing** other IDs. |
| **Re-ingest** | Re-chunk one **source**; replaces that source’s vectors only. |
| **GGUF** | One possible **on-disk weight format** (common with llama.cpp); **not** a Big Brain requirement. |
| **SFT** | Supervised fine-tuning JSONL (chat format with RAG system blocks). |