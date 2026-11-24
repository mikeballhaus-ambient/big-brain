# Docker Compose

**Run the full stack from WSL2** — see [`../../docs/docker-wsl-setup.md`](../../docs/docker-wsl-setup.md).

## Scaffold status

| File | Status |
|------|--------|
| `compose.yml` | Chroma runnable; `api`/`web`/`llm` need Phase 1 Dockerfiles |
| `.env.example` | Template |
| `compose.dev.yml` | Not created yet |

## Quick start (Chroma only, until Phase 1)

```bash
cd ~/projects/big-brain/runtime/compose
cp .env.example .env
docker compose up chroma -d
```

Full stack (when `app` profile services build):

```bash
docker compose --profile app up --build
```