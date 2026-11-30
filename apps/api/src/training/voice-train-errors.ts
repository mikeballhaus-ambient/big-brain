const GPU_FALLBACK =
  "Training failed. Your computer needs an NVIDIA graphics card and Docker running.";

export function userFacingVoiceTrainError(
  detail: string,
  service: "train" | "train-merge",
): string {
  const d = detail.trim();
  const lower = d.toLowerCase();

  if (/missing training file/i.test(d)) {
    return (
      "The train container could not find your bundle.jsonl under /data. " +
      "Set BB_HOST_DATA_DIR to your host data folder (Docker Desktop: \\\\wsl.localhost\\Ubuntu\\home\\<you>\\projects\\big-brain\\data). " +
      "See docs/devcontainer.md."
    );
  }
  if (/no module named ['"]rich['"]/i.test(d)) {
    return (
      "Training image is missing the `rich` package. Rebuild: npm run train:build-image"
    );
  }
  if (
    /could not import module/i.test(d) ||
    /install training deps/i.test(d) ||
    /bloompretrainedmodel/i.test(d) ||
    /failed to import trl/i.test(d)
  ) {
    return (
      "The training Docker image needs a rebuild (dependency mismatch). From repo root run: " +
      "docker compose -f runtime/compose/compose.yml -f runtime/compose/compose.dev.yml " +
      "-f runtime/compose/compose.train.yml --profile train build train"
    );
  }
  if (/model type [`']qwen3[`']/i.test(d) || /does not recognize this architecture/i.test(d)) {
    return (
      "The training image needs a newer Transformers build for Qwen3. Rebuild: npm run train:build-image"
    );
  }
  if (
    /sm_120/i.test(d) ||
    /no kernel image is available/i.test(d) ||
    /not compatible with the current pytorch/i.test(d)
  ) {
    return (
      "Your GPU (RTX 50-series / sm_120) needs the CUDA 12.8 training image. " +
      "Rebuild: npm run train:build-image (Dockerfile must use pytorch 2.7+ cuda12.8)."
    );
  }
  if (/cuda not available/i.test(d)) {
    return GPU_FALLBACK;
  }
  if (service === "train-merge" && /missing adapter/i.test(d)) {
    return "Install failed — train the voice first (adapter missing on disk).";
  }
  if (/entrypoint\.sh.*no such file/i.test(d) || /stat \/train\/entrypoint\.sh/i.test(d)) {
    return (
      "Install failed — the train-merge Docker image is out of date. Rebuild both workers: npm run train:build-image"
    );
  }

  const errLine = d
    .split("\n")
    .map((l) => l.trim())
    .find((l) =>
      /^(RuntimeError|ValueError|CUDA|Traceback|no kernel image)/i.test(l),
    );
  if (errLine) return errLine.length > 400 ? `${errLine.slice(0, 397)}…` : errLine;

  const line =
    d
      .split("\n")
      .map((l) => l.trim())
      .find(
        (l) =>
          l.length > 8 &&
          !l.startsWith("Container ") &&
          !/^Base model:/i.test(l) &&
          !/^JSONL:/i.test(l),
      ) ?? "";
  if (line) return line.length > 400 ? `${line.slice(0, 397)}…` : line;

  return service === "train" ? GPU_FALLBACK : "Could not install this voice for chat.";
}