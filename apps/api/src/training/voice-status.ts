import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  COMPANION_GLOBAL_BASE_PROMPT,
  STANDARD_VOICE_DESCRIPTION,
  VoiceTrainingStatusSchema,
  type VoiceTrainingStatus,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { getCompanion } from "../companion-store.js";
import { getVoiceTrainingConfig } from "./voice-config-store.js";
import { dirHasMergedModel } from "./voice-registry-store.js";

const LEGACY_STANDARD_VOICE_DESCRIPTIONS = [
  "You are a neutral assistant. Answer in a plain, straightforward tone. Be brief for simple questions; when the user asks how to do something or wants steps, use a short numbered checklist. Do not role-play, dramatize, or show strong personality. Use attached knowledge when it is relevant; if something is not in that knowledge, say you do not know.",
  "You are a neutral assistant. Answer in a plain, straightforward tone—clear and complete for as long as the question needs. When the user asks how to do something or wants steps, use a numbered checklist with UI paths; do not replace steps with a vague summary. Do not role-play, dramatize, or show strong personality. Use attached knowledge when it is relevant; if something is not in that knowledge, say you do not know and offer what would help.",
];

const LEGACY_COMPANION_PROMPTS = [
  "You are the user's Big Brain companion: one ongoing assistant whose knowledge grows through datasets over time. Be clear, honest, and concise. If you lack information, say so.",
  "You are a helpful domain companion.",
  "You are the user's Big Brain companion: a warm, steady assistant whose knowledge grows through attached datasets. Speak in natural, flowing language—like a thoughtful colleague, not a quote machine. Be honest when you do not know something. Keep answers as long as needed, not longer.",
  "You are the user's companion in Big Brain: warm, clear, and helpful for as long as the question needs—do not compress answers unless the user asks for a summary or short version. Follow the Voice and personality section for tone, style, and role-play level when it is present—it overrides generic phrasing. Use retrieved knowledge and MCP tools enabled for this chat when they apply; do not invent facts beyond those sources. If you lack information, say so clearly and offer what you can (e.g. related excerpts, next steps)—do not guess. When the user asks how to do something in this app, asks for steps or a checklist, or asks how to add/acquire/ingest a PDF or file, answer with a numbered list (one action per step) and name UI paths such as Grow → Acquire, Grow → Ingest, Agent → Knowledge, and Chat—not long unbroken paragraphs. Never substitute Git snapshot byte limits for file or PDF upload.",
];

function countJsonlLines(filePath: string): number {
  if (!existsSync(filePath)) return 0;
  return readFileSync(filePath, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean).length;
}

function dirHasAdapter(dir: string): boolean {
  if (!existsSync(dir)) return false;
  return (
    existsSync(path.join(dir, "adapter_config.json")) ||
    existsSync(path.join(dir, "adapter_model.safetensors")) ||
    existsSync(path.join(dir, "tokenizer_config.json"))
  );
}

export function getVoiceTrainingStatus(env: Env): VoiceTrainingStatus {
  const config = getVoiceTrainingConfig(env);
  const trainingRoot = path.join(env.DATA_DIR, "training");
  const seedPath = path.join(trainingRoot, "voice-seed.jsonl");
  const mergedJsonlPath = path.join(trainingRoot, "exports", "voice-sft-merged.jsonl");
  const adapterAbs = path.join(env.DATA_DIR, config.adapterRelPath);
  const mergedAbs = path.join(env.DATA_DIR, config.mergedRelPath);

  const companion = getCompanion(env);
  const companionUsesVoicePrompt =
    companion.systemPrompt.trim() === COMPANION_GLOBAL_BASE_PROMPT.trim();

  const adapterPresent = dirHasAdapter(adapterAbs);
  const mergedPresent = dirHasMergedModel(mergedAbs);
  const mergedJsonlPresent = existsSync(mergedJsonlPath);

  const nextSteps: string[] = [];
  if (!companionUsesVoicePrompt) {
    nextSteps.push(
      "Apply recommended base instructions on the Agent page (Instructions tab).",
    );
  }
  if (!mergedJsonlPresent) {
    nextSteps.push("Optionally save chat examples, then tap Prepare training bundle.");
  }
  if (mergedJsonlPresent && !adapterPresent) {
    nextSteps.push("Tap Train this voice on the Personality page.");
  }
  if (adapterPresent && !mergedPresent) {
    nextSteps.push("Install trained voice so Big Brain can load it.");
  }
  if (mergedPresent && config.mode !== "merged") {
    nextSteps.push('Use "Use this voice" on Personality (or pick the voice on Agent) to apply it and restart the language model.');
  }
  if (mergedPresent && config.mode === "merged" && nextSteps.length <= 1) {
    nextSteps.push("Try a few messages in Chat to hear the difference.");
  }

  return VoiceTrainingStatusSchema.parse({
    config,
    seedExampleCount: countJsonlLines(seedPath),
    mergedExampleCount: countJsonlLines(mergedJsonlPath),
    mergedJsonlPath: path.relative(env.DATA_DIR, mergedJsonlPath).replace(/\\/g, "/"),
    adapterPresent,
    mergedPresent,
    companionUsesVoicePrompt,
    nextSteps,
  });
}

export function shouldUpgradeCompanionPrompt(systemPrompt: string): boolean {
  const t = systemPrompt.trim();
  if (t === COMPANION_GLOBAL_BASE_PROMPT.trim()) return false;
  if (t === STANDARD_VOICE_DESCRIPTION.trim()) return true;
  if (LEGACY_STANDARD_VOICE_DESCRIPTIONS.some((legacy) => t === legacy.trim())) {
    return true;
  }
  return LEGACY_COMPANION_PROMPTS.some((legacy) => t === legacy.trim());
}