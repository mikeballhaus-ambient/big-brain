# Phase 1 — Scaffold (initial milestone complete)

**Prereq:** Phase 0 exit criteria met. **Docker on WSL2** is the delivery path—not native Windows `npm run dev`.

## Tasks (checklist)

- [x] `package.json` at repo root — workspaces + `docker:up` / `docker:down` scripts
- [x] `runtime/compose/compose.yml` — chroma + llm-stub + api + web (`--profile app`)
- [x] `apps/api/Dockerfile`, `apps/web/Dockerfile`
- [x] `apps/web` — Vite Vue TS, PrimeVue, Tailwind, Router shell
- [x] `apps/api` — Fastify, Zod, env `CHROMA_URL`, `LLM_URL`
- [x] `packages/shared` — ParseProfile + Agent + `RuntimeConfig` (Zod)
- [x] `runtime/compose/.env.example` + docs [`docker-wsl-setup.md`](../docs/docker-wsl-setup.md)
- [x] `data/` gitignored — sqlite, blobs, models (bind-mounted into containers)
- [x] `runtime/manifest/models.json` — pinned model URLs (placeholder)

## First runnable milestone (from WSL)

```bash
cd ~/projects/big-brain
docker compose -f runtime/compose/compose.yml --profile app up --build
curl http://localhost:4100/api/v1/runtime/status
```

- Web nav matches `design/screens-and-routes.md`
- Settings → **Runtime** shows chroma + llm reachability from `api` container

## Do not implement yet in Phase 1

- Full ingest, SSRF fetch, RAG retrieval
- Real llama GPU image (stub `llm` ok until GGUF workflow defined)
- [x] `compose.dev.yml` + `npm run dev` — Vite on `:5174`, tsx API on `:4101`, Compose chroma/llm

## IDE

- Cursor **Remote - WSL** on Linux clone path