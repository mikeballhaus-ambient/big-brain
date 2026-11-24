# Phase 1 — Scaffold (not started)

**Prereq:** Phase 0 exit criteria met. **Docker on WSL2** is the delivery path—not native Windows `npm run dev`.

## Tasks (checklist)

- [ ] `package.json` at repo root — workspaces + `docker:up` / `docker:down` scripts
- [ ] `runtime/compose/compose.yml` — chroma + llm + api + web (finalize stub)
- [ ] `apps/api/Dockerfile`, `apps/web/Dockerfile`
- [ ] `apps/web` — Vite Vue TS, PrimeVue, Tailwind, Router shell
- [ ] `apps/api` — Fastify, Zod, env `CHROMA_URL`, `LLM_URL`
- [ ] `packages/shared` — ParseProfile + Agent + `RuntimeConfig` (Zod)
- [ ] `runtime/compose/.env.example` + docs [`docker-wsl-setup.md`](../docs/docker-wsl-setup.md)
- [ ] `data/` gitignored — sqlite, blobs, models (bind-mounted into containers)
- [ ] `runtime/manifest/models.json` — pinned model URLs (placeholder)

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
- `compose.dev.yml` hot reload (Phase 1b)

## IDE

- Cursor **Remote - WSL** on Linux clone path