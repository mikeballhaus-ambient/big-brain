# Runtime assets (placeholder)

**Phase 1+:** supervisor scripts, llama-server binaries, model manifest, optional Docker Compose.

| Planned path | Purpose |
|--------------|---------|
| `manifest/models.json` | Pinned HF URLs, GGUF names, VRAM tiers |
| `compose/compose.yml` | **Primary** — full stack on WSL2 Docker |
| `bin/` | Platform `llama-server` (gitignored; downloaded by setup script) |

Design: [`docs/inference-runtime.md`](../docs/inference-runtime.md).