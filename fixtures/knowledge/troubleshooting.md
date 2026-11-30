# Big Brain troubleshooting (fixture)

**Marker:** `FIXTURE-TROUBLESHOOT-3n7q`

Extended guide: see **`guide/getting-started.md`**, **`guide/runtime-and-models.md`**, **`guide/faq-and-glossary.md`**.

## Dev won't start

- Run inside the **Dev Container** (`big-brain/` root), not the parent `LLM_Workspace` folder.
- `npm run dev` needs **Docker** for Chroma + **llm-chat** + **llm-embed** (`npm run dev:infra`).
- Set `BB_DEV_DOCKER_HOST` if Docker is not reachable at the default host from inside the container.
- API listens on **4101**, Vite on **5174** — use the **Vite** URL in the browser so `/api` proxies correctly.
- After API code changes, **restart the API** (Vite HMR does not restart Fastify).
- If `npm run dev` exits right after `[dev-auto-seed]` with SIGTERM to api/web — upgrade `package.json` dev script uses `--kill-others-on-fail` not `-k` (one-shot seed must not be `--kill-others`).
- LLM containers slow or exited: `docker logs big-brain-llm-chat-1`, `docker logs big-brain-llm-embed-1`. **Embed** needs `--trust-remote-code` (shipped in compose) and **max_model_len 2048** for nomic (not 8192). RTX 50-series may need newer vLLM image tags.

## Runtime / chat

- **Excerpts from: retrieval failed** + `json.data is not iterable` or embed errors: embeddings must come from **`llm-embed`** (`EMBED_URL`, port **8082**), not **`llm-chat`**. Compose defaults **`RAG_EMBED_LOCAL=0`** (nomic **768-dim**). **Re-ingest** after switching embed path (e.g. MiniLM 384 vs nomic 768). Confirm **Runtime → LLM ready** (chat) and embed health on Runtime status; `docker logs big-brain-llm-embed-1`.
- **Settings → Runtime**: LLM must be **ready** before chat send is enabled.
- **Verify manifest** if model ids mismatch disk.
- **`npm run dev`** starts **llm-chat** + **llm-embed**; personality overlay (LoRA / merged) applies to **llm-chat** only when adapter files exist.
- RAG needs datasets **ingested** (`chunkCount > 0`) and **attached** on the Agent.
- **LLM error 400 (context length)** / answers cut off: chat default is often **4096** tokens (`BB_VLLM_MAX_MODEL_LEN`). Large RAG + MCP + history can exceed that — new chat or detach a dataset. On **16 GB** VRAM, try **8192** + `BB_VLLM_GPU_MEM_UTIL=0.65` in `runtime/compose/.env`, then recreate **llm-chat** (Settings → Runtime → Restart LLM). Keep **embed** at **2048** max len for nomic.
- “No access to snapshot” / stale behavior: restart API after pulling code; confirm ingest jobs `done`.

## Ingest

- Only sources with extract **ready** appear on Ingest.
- GitHub repos: use **path prefix** on huge trees; respect `GIT_SNAPSHOT_MAX_BYTES`.
- **Ingest jobs** track status; failed embed usually means **llm-embed** not healthy.
- **Chroma add failed … dimension 768 does not match … 384** — collection was built with CPU MiniLM (`RAG_EMBED_LOCAL=1`) and ingest now uses nomic **768**. **Re-ingest all sources** on that dataset (bulk **Approve all & re-ingest**); first write drops the old collection and recreates at 768. Until every source is re-ingested, RAG may be incomplete for that dataset.
- Dataset delete should drop Chroma collections. Orphans: `npm run data:cleanup-orphans`.

## UI shows indexed wrong

- Historical bug: migrations dropped `ingest_jobs` while Chroma still had vectors → “Needs review” and empty chunk counts. API **repair on boot** + cleanup script; re-apply ingest if needed.

## Voices (Train)

- **Personalities** = prompt on the Agent. **Train voices** = LoRA (GPU, Docker train profile).
- Train fails with **`/usr/bin/env: 'sh\r': No such file or directory`**: `runtime/training/entrypoint.sh` had Windows line endings — fix in repo, then **`npm run train:build-image`** and retry Train.
- Delete voice failed with **EACCES**: train artifacts may be **root-owned** — `sudo chown -R "$(id -u):$(id -g)" data/models data/training`.
- Registry still updates on delete with warnings if disk remove fails.

## Sample content

- First `npm run dev` on an **empty** workspace auto-seeds guide + books + **Storyteller** (`DEV_AUTO_SEED_SAMPLES=0` to disable).
- `npm run seed:samples` — manual full seed.
- After **expanding guide files** in git: re-upload changed files in **Acquire** (or replace extract), then **Re-ingest** on **Datasets** or **Grow → Ingest → Already indexed**. Auto-seed skips when datasets already exist.
- Re-running `npm run seed:samples` on an existing **Big Brain guide** dataset may skip duplicates — use **Re-ingest** or manual file upload for updated fixture text.

## Network / SSRF in dev

- Local URL fixtures require `ALLOW_HTTP_URL_FETCH` and allowlisted hosts (`127.0.0.1`, `localhost`).
- Production path is HTTPS-only with stricter SSRF.

## Still stuck?

Ask the agent with **Big Brain guide** attached: cite marker `FIXTURE-GUIDE-FAQ` or this file’s marker `FIXTURE-TROUBLESHOOT-3n7q`.