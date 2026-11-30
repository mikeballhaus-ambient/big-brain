export type VoiceTrainStepProgress = {
  current: number;
  total: number;
};

export type VoiceTrainProgressPayload = {
  phase: string;
  message: string;
  step?: VoiceTrainStepProgress;
  /** Only set when derived from step ratio or explicit tqdm percent — never guessed. */
  percent?: number;
};

function isDockerBuildNoise(t: string): boolean {
  if (/^#\d+\s/.test(t)) return true;
  if (/^=+>\s/.test(t)) return true;
  if (/\bCACHED\b/.test(t)) return true;
  if (/^(Collecting|Downloading|Installing|Requirement already|Unpacking)\b/i.test(t)) {
    return true;
  }
  if (/^\s*\d+\s*\|\s*$/.test(t)) return true;
  return false;
}

const BIG_BRAIN_PROGRESS = /BIG_BRAIN_PROGRESS\s+step=(\d+)\s+total=(\d+)/;
const BIG_BRAIN_PHASE = /BIG_BRAIN_PHASE\s+message=(.+)/;

/** Map trainer / Docker logs to UI-safe progress (no raw build spew). */
export function parseVoiceTrainLine(
  line: string,
  service: "train" | "train-merge",
): VoiceTrainProgressPayload | null {
  const t = line.trim();
  if (!t) return null;

  const bb = t.match(BIG_BRAIN_PROGRESS);
  if (bb) {
    const current = Number(bb[1]);
    const total = Number(bb[2]);
    if (total > 0 && current >= 0 && current <= total) {
      return {
        phase: "training",
        message: `Training step ${current} of ${total}`,
        step: { current, total },
        percent: Math.round((current / total) * 100),
      };
    }
  }

  const phaseTag = t.match(BIG_BRAIN_PHASE);
  if (phaseTag) {
    const message = phaseTag[1]!.trim();
    const phase = message.toLowerCase().includes("sav") ? "saving" : "loading_model";
    return { phase, message };
  }

  if (isDockerBuildNoise(t)) {
    return {
      phase: "setup",
      message:
        service === "train"
          ? "Building or updating the training container (first run can take several minutes)…"
          : "Preparing the merge worker…",
    };
  }

  const lower = t.toLowerCase();
  if (lower.includes("pulling") || lower.includes("download complete")) {
    return { phase: "setup", message: "Downloading training image layers…" };
  }
  if (lower.includes("pull complete") || lower.includes("already exists")) {
    return { phase: "setup", message: "Docker image ready." };
  }
  if (lower.includes("building")) {
    return { phase: "setup", message: "Building training container…" };
  }
  if (lower.includes("creating") && lower.includes("container")) {
    return { phase: "setup", message: "Starting GPU training container…" };
  }

  if (t.startsWith("Base model:")) {
    return { phase: "loading_model", message: "Loading base model on GPU…" };
  }
  if (t.startsWith("JSONL:")) {
    return { phase: "loading_model", message: "Loading training examples…" };
  }

  const tqdm = t.match(/^\s*(\d+)%\|.*?(\d+)\/(\d+)/);
  if (tqdm) {
    const pct = Number(tqdm[1]);
    const current = Number(tqdm[2]);
    const total = Number(tqdm[3]);
    if (total > 0 && current <= total && pct >= 0 && pct <= 100) {
      return {
        phase: "training",
        message: `Training step ${current} of ${total}`,
        step: { current, total },
        percent: pct,
      };
    }
  }

  const steps = t.match(/\b(\d+)\/(\d+)\s+\[/);
  if (steps) {
    const current = Number(steps[1]);
    const total = Number(steps[2]);
    if (total > 0 && total <= 100_000 && current <= total) {
      return {
        phase: "training",
        message: `Training step ${current} of ${total}`,
        step: { current, total },
        percent: Math.round((current / total) * 100),
      };
    }
  }

  if (service === "train-merge" && (lower.includes("merge") || lower.includes("merging"))) {
    return { phase: "merge", message: "Merging adapter into chat weights…" };
  }
  if (t.startsWith("Done.") || lower.includes("adapter saved")) {
    return { phase: "saving", message: "Saving trained adapter…" };
  }

  if (
    /^(error|warning|traceback)\b/i.test(t) ||
    /\b(exception|fatal|critical)\b:/i.test(t)
  ) {
    return { phase: "log", message: t.slice(0, 200) };
  }

  if (lower.startsWith("time=") || lower.includes("attaching to")) return null;
  return null;
}

/** @deprecated use parseVoiceTrainLine */
export function voiceTrainLogToMessage(
  line: string,
  service: "train" | "train-merge",
): string | null {
  return parseVoiceTrainLine(line, service)?.message ?? null;
}