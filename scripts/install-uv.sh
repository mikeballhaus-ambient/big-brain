#!/usr/bin/env bash
# MCP Time server runs via `uvx mcp-server-time`. Installs to ~/.local/bin (on PATH).
set -euo pipefail
if command -v uvx >/dev/null 2>&1; then
  echo "uv/uvx already installed: $(command -v uvx)"
  uvx --version
  exit 0
fi
curl -LsSf https://astral.sh/uv/install.sh | sh
echo "Installed uv: $(command -v uvx)"
uvx --version