# Dev Containers (required)

All Big Brain **product development** happens inside the repo **dev container** so tooling matches Linux (Node, npm, tests, Docker CLI). Cursor and VS Code use the same flow.

**Prereqs:** [`docker-wsl-setup.md`](docker-wsl-setup.md) (Docker Desktop, WSL2, optional GPU).

## Extensions

| Editor | Extension |
|--------|-----------|
| Cursor | **Dev Containers** (same family as VS Code) |
| VS Code | **Dev Containers** |

Also recommended: **Docker** (view Compose services).

## One-time flow

1. **Clone or open** a single `big-brain/` folder (example on WSL):

   ```bash
   mkdir -p ~/projects
   git clone <remote-url> ~/projects/big-brain
   ```

   From Windows Explorer: `\\wsl$\Ubuntu\home\<you>\projects\big-brain`

2. **Open** the **`big-brain`** folder in Cursor/VS Code.

3. **Reopen in Container**
   - Command palette: `Dev Containers: Reopen in Container`
   - Or notification: “Reopen in Container” when `.devcontainer/` is detected

4. Wait for image build + `postCreateCommand` (`npm install`, `scripts/install-uv.sh` for Fetch MCP via `uvx`).

   Missing `uvx` on an older container: `npm run setup:uv`, then restart `npm run dev`.

5. **Start daily development** (integrated terminal — you should be `node@...` in Linux):

   ```bash
   cp -n runtime/compose/.env.example runtime/compose/.env
   npm run dev
   ```

6. Browser on Windows: **http://localhost:5174** (Vite + HMR; API on `:4101`)

**Prod-like** smoke (nginx): `npm run docker:up` → **http://localhost:4100** (can run alongside `npm run dev`).

## How the pieces fit

| Layer | Where it runs |
|-------|----------------|
| **Cursor UI** | Windows |
| **Editor + terminal + npm + tests** | **Dev container** (Linux) |
| **Chroma, llm-chat, llm-embed (dev)** | **Compose** — `npm run dev:infra` |
| **API + Vite (dev)** | **Node on dev container** — `npm run dev` |
| **Full stack (smoke)** | **Compose** — `npm run docker:up` (api + web images) |
| **Source files** | Host `big-brain/` → `/workspaces/big-brain` |

`docker-outside-of-docker` in [`.devcontainer/devcontainer.json`](../.devcontainer/devcontainer.json) wires the container’s `docker` CLI to the host engine (Docker Desktop).

## Daily commands (inside dev container)

```bash
npm run dev                    # default: infra + API (tsx) + Vite HMR @ :5174
npm run dev:infra:down         # stop chroma + llm-chat + llm-embed
npm run build                  # workspaces build (optional)
npm run docker:up              # prod-like stack
npm run docker:logs
npm run docker:down
```

## Verify you are in the dev container

| Check | Expected |
|-------|----------|
| Terminal prompt | Linux user (e.g. `node`) |
| `uname -a` | Linux |
| `node -v` | v22.x |
| `docker compose version` | Works (no “command not found”) |
| Cursor remote indicator | **Dev Container** (not “WSL” alone) |

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| “Docker not found” in dev container | Rebuild container; ensure Docker Desktop is running |
| `permission denied` on Docker socket | On Windows, use Docker Desktop WSL integration; reload container |
| Port 5174 in use | Another Vite instance; stop it or set `VITE_DEV_PORT` |
| **`localhost:5174` refused on Windows** | Run **`npm run dev`** (not only `docker:up` — that serves **:4100**). Cursor **Ports** tab: confirm **5174** is forwarded (green). Rebuild dev container after `.devcontainer` changes. Try `http://127.0.0.1:5174`. Update **Dev Containers** extension (Cursor: `anysphere.remote-containers` ≥ 1.0.14). |
| `Timed out waiting for Chroma/LLM` | `npm run dev:infra`; wait for **both** GPU services; set `BB_DEV_DOCKER_HOST` if not on `172.17.0.1` |
| API cannot reach Chroma/LLM | Infra must use `compose.dev.yml` (Chroma `8000`, chat `8081`, embed `8082`); API uses `scripts/docker-dev-host.mjs` |
| Slow file watch / ingest | Open repo from **WSL path**, not `C:\` only |
| **Personality → Train** fails; train logs say **Missing training file**; or **LLM** crashes loading `models/voices/.../merged` (no `config.json`) | Host Docker bind-mount: set **`BB_HOST_DATA_DIR`** to the **real WSL/host** `data/` folder (e.g. `\\wsl.localhost\Ubuntu\home\<you>\projects\big-brain\data`), not only the dev-container `/workspaces/.../data` path. Train **and** Runtime LLM restart both use this via the API. Rebuild the dev container after `.devcontainer` changes. |
| Train container not grouped under **big-brain** in Docker Desktop | **`docker compose run`** one-offs are ephemeral; dev container is separate. Stack group is **`compose up`** services (`chroma`, `llm-chat`, `llm-embed`). |
| Still on Windows shell | **Reopen in Container** again; do not use outer PowerShell for npm |
| API changes to `@big-brain/shared` | `tsc -w` updates dist; restart API terminal if types drift |

## Configuration files

| File | Purpose |
|------|---------|
| [`.devcontainer/devcontainer.json`](../.devcontainer/devcontainer.json) | Image, features, ports `5174` / `4101` / `4100`, `npm install` |
| [`.devcontainer/Dockerfile`](../.devcontainer/Dockerfile) | Node 22 bookworm base |
| [`runtime/compose/compose.dev.yml`](../runtime/compose/compose.dev.yml) | Localhost ports for dev infra |

To change Node or features, edit these files and **Rebuild Container**.