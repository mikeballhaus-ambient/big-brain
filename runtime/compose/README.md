# Docker Compose

**Run from repo root** via `npm run docker:up` (prod-like) or `npm run dev` (daily development).

## Files

| File | Purpose |
|------|---------|
| `compose.yml` | Chroma + `llm-chat` + `llm-embed` + production `api` + nginx `web` (`--profile app`) |
| `compose.dev.yml` | Overlay: publish Chroma `8000`, chat `8081`, embed `8082` on localhost for **host-run** API/Vite |
| `compose.train.yml` | Optional **`train`** profile — stub worker; mount `data/training` (see Grow → Train) |
| `.env.example` | Copy to `.env` before first `docker compose` |

## Daily development (`npm run dev`)

1. Starts **Chroma + llm-embed + llm-chat** (GPU). If `data/training/voice-config.json` is **adapter** or **merged** and weights exist, `dev-infra-up.mjs` adds `compose.voice-lora.yml` / `compose.voice-llm.yml` on **llm-chat only**.
2. Runs **shared** `tsc -w`, **API** `tsx watch` on `:4101`, **Vite** on **`:5174`** (proxies `/api` → API).

Browser: **http://localhost:5174** (override with `VITE_DEV_PORT`).

```bash
npm run dev              # infra + wait + shared + api + vite
npm run dev:infra:down   # stop chroma + llm-chat + llm-embed
```

Embed design: [`../../design/embed-runtime.md`](../../design/embed-runtime.md).

## Prod-like smoke (`npm run docker:up`)

Full stack: nginx static web + API in containers on **http://localhost:4100**.

```bash
npm run docker:up
curl -s http://localhost:4100/api/v1/runtime/status
npm run docker:down
```

## HF model cache (`bb-hf-cache`)

`llm-chat` and `llm-embed` share the **named volume** `bb-hf-cache` (not a bind mount under `data/hf-cache/`).

**Why:** With **docker-outside-of-docker** (dev container → Docker Desktop), bind paths like `/workspaces/big-brain/data/...` map to a **small full overlay** (~15 GB), not your WSL ext4 disk — downloads fail with “only 514 MB free”.

After compose changes or AWQ model switches:

```bash
docker compose -f runtime/compose/compose.yml -f runtime/compose/compose.dev.yml --profile app up -d --force-recreate llm-chat llm-embed
docker exec big-brain-llm-chat-1 df -h /hf-cache   # should show docker_data size, not 15G overlay
```

To wipe cache: `docker volume rm big-brain_bb-hf-cache` (containers stopped).

## v1 dataset migration

If you re-index or import external vectors, the API picks up the manifest from [`runtime/manifest/models.json`](../manifest/models.json). Switching embed path or dimensions **requires re-ingest**. See [`../../design/embed-runtime.md`](../../design/embed-runtime.md).