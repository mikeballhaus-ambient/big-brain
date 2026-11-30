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

### RTX 50-series (5080/5090, sm_120)

The pinned **`vllm/vllm-openai` image must be v0.9.2+** (CUDA 12.8, sm_120 kernels). **v0.9.0** / **v0.8.5** can load weights then fail with:

`CUDA error: no kernel image is available for execution on the device`

If `npm run dev` times out on LLM while Chroma is ready, run `docker logs big-brain-llm-chat-1` and `docker logs big-brain-llm-embed-1`.

If Blackwell hits `cutlass_scaled_mm` / `no kernel image` on bf16/FP8, try **AWQ light** default or add **`--enforce-eager`** to **`llm-chat`** command as a stability fallback.

**Personality → Train:** The `train` compose image uses `pytorch/pytorch:2.7.1-cuda12.8-cudnn9-runtime`. Older PyTorch 2.4 + CUDA 12.4 images warn `sm_120 is not compatible` and fail with `no kernel image is available`. After Dockerfile changes, run `npm run train:build-image`.

VRAM on 16 GB laptops: chat defaults in `runtime/compose/.env.example` — `BB_VLLM_GPU_MEM_UTIL=0.50`; embed `BB_VLLM_EMBED_GPU_MEM_UTIL=0.18`. Recreate **`llm-chat`** / **`llm-embed`** after changing `.env`.

### HF download: `No space left on device`

If logs show that during weight download:

1. **Docker Desktop** → Settings → Resources → increase **Virtual disk** (often the real limit on Windows, not WSL ext4).
2. Free images: `docker system prune -a` (keeps running containers; removes unused images including old vLLM tags).
3. Weights cache: Docker volume **`bb-hf-cache`** shared by **`llm-chat`** and **`llm-embed`** (dev container bind mounts to `/workspaces/...` hit a **~15 GB full overlay** — use the volume). Ensure **~15 GB+** free in **Docker Desktop** disk (`docker system df -v`). Compose sets `TMPDIR=/hf-cache/tmp`.

If this fails, fix GPU passthrough **before** Big Brain **`llm-chat`** / **`llm-embed`** services.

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

- **Required for product work:** **Dev Containers: Reopen in Container** — see [`devcontainer.md`](devcontainer.md)
- Avoid a second stale clone only on `C:\Users\...` for daily edits

## Troubleshooting

| Symptom | Check |
|---------|--------|
| `localhost:4100` refused | Port publish in compose; `docker ps` |
| LLM OOM in container | Smaller quant; fewer `N_GPU_LAYERS`; smaller embed model |
| Slow ingest | Chroma volume on WSL disk, not `/mnt/c` |
| API cannot reach LLM | Use `llm-chat` / `llm-embed`, not `localhost` inside `api` container |
| No GPU in container | `nvidia-smi` in WSL; toolkit; `deploy.resources.reservations` in compose |