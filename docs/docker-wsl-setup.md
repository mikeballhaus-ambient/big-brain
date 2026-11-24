# Docker + WSL setup (Windows)

One-time setup so **all** Big Brain services run in containers from WSL2.

## 1. WSL2

```powershell
wsl --install -d Ubuntu
wsl --update
```

Use **WSL2** (not WSL1). Verify: `wsl -l -v`.

## 2. Docker

**Option A — Docker Desktop (typical)**

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/)
2. Settings → **Resources → WSL integration** → enable your Ubuntu distro
3. Settings → **General** → use WSL2 based engine

**Option B — Docker Engine inside WSL**  
Advanced; only if you avoid Desktop. Document separately when needed.

## 3. NVIDIA GPU in WSL

1. Windows: recent NVIDIA driver with **WSL CUDA** support
2. Inside WSL:

```bash
# Verify GPU visible in WSL (not only in Windows)
nvidia-smi
```

3. Install [NVIDIA Container Toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/install-guide.html) for your WSL Linux distro
4. Test:

```bash
docker run --rm --gpus all nvidia/cuda:12.8.0-base-ubuntu22.04 nvidia-smi
```

If this fails, fix GPU passthrough **before** Big Brain `llm` service.

## 4. Clone repo in WSL

```bash
mkdir -p ~/projects && cd ~/projects
git clone <your-big-brain-remote> big-brain
cd big-brain
```

Avoid developing with the repo **only** on `/mnt/c/Users/...` when using large GGUF and Chroma volumes.

Optional: keep a Windows clone for Cursor **Remote-WSL** opening `\\wsl$\Ubuntu\home\...`.

## 5. First run (when compose exists)

```bash
cd ~/projects/big-brain
cp runtime/compose/.env.example runtime/compose/.env
# Edit: GPU layers, model paths under ./data/models
docker compose -f runtime/compose/compose.yml up --build
```

Open from Windows: `http://localhost:4100`

## 6. Cursor / IDE

- **Recommended:** Cursor **Remote - WSL** on `~/projects/big-brain`
- Agent rules: workspace root = `big-brain/` inside WSL paths

## Troubleshooting

| Symptom | Check |
|---------|--------|
| `localhost:4100` refused | Port publish in compose; `docker ps` |
| LLM OOM in container | Smaller quant; fewer `N_GPU_LAYERS`; smaller embed model |
| Slow ingest | Chroma volume on WSL disk, not `/mnt/c` |
| API cannot reach LLM | Use service hostname `llm`, not `localhost` inside `api` container |
| No GPU in container | `nvidia-smi` in WSL; toolkit; `deploy.resources.reservations` in compose |