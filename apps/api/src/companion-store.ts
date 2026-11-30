import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  AgentProfileSchema,
  COMPANION_GLOBAL_BASE_PROMPT,
  DEFAULT_COMPANION,
  DEFAULT_COMPANION_MCP_SERVER_IDS,
  DEFAULT_STANDARD_VOICE_ID,
  STANDARD_VOICE_DESCRIPTION,
  STANDARD_VOICE_NAME,
  extractVoicePersonalityBlock,
  stripVoicePersonalityBlock,
  type AgentProfile,
} from "@big-brain/shared";
import type { CompanionPatchRequest } from "@big-brain/shared";
import type { Env } from "./env.js";
import { getDatasetById } from "./db/datasets.js";
import { listMcpServers } from "./mcp/mcp-store.js";
import { getVoiceTrainingConfig } from "./training/voice-config-store.js";
import {
  getVoice,
  listVoices,
  patchVoice,
  upsertPresetVoice,
} from "./training/voice-registry-store.js";

/** Pre–Agent-rename default display name; migrated once on read. */
const LEGACY_DEFAULT_DISPLAY_NAME = "Companion";

function storePath(dataDir: string): string {
  return path.join(dataDir, "companion.json");
}

function migrateLegacyDisplayName(
  env: Env,
  profile: AgentProfile,
): AgentProfile {
  if (profile.name !== LEGACY_DEFAULT_DISPLAY_NAME) return profile;
  const next = AgentProfileSchema.parse({
    ...profile,
    name: DEFAULT_COMPANION.name,
  });
  return writeCompanion(env, next);
}

function defaultProfile(): AgentProfile {
  return AgentProfileSchema.parse({
    id: DEFAULT_COMPANION.id,
    name: DEFAULT_COMPANION.name,
    description: "Singleton agent — knowledge grows via attached datasets.",
    systemPrompt: DEFAULT_COMPANION.systemPrompt,
    datasetIds: [],
    ragTopK: 8,
    temperature: 0.7,
    ragFocusDatasetIds: [],
    ragExtraGroundingRules: "",
    defaultMcpServerIds: [...DEFAULT_COMPANION_MCP_SERVER_IDS],
  });
}

/** Store base-only system prompt; personality lives on `voice.description`. */
function migrateCompanionSystemPromptToBase(
  env: Env,
  profile: AgentProfile,
): AgentProfile {
  const { base, personality } = extractVoicePersonalityBlock(profile.systemPrompt);
  if (!personality) {
    const normalized = base || profile.systemPrompt;
    if (normalized === profile.systemPrompt) return profile;
    return writeCompanion(
      env,
      AgentProfileSchema.parse({ ...profile, systemPrompt: normalized }),
    );
  }
  const nextBase = base || COMPANION_GLOBAL_BASE_PROMPT;
  const registry = listVoices(env);
  const config = getVoiceTrainingConfig(env);
  const activeId = registry.activeVoiceId ?? config.activeVoiceId;
  if (activeId) {
    const voice = getVoice(env, activeId);
    if (voice && !voice.description?.trim()) {
      patchVoice(env, activeId, { description: personality });
    }
  }
  return writeCompanion(
    env,
    AgentProfileSchema.parse({ ...profile, systemPrompt: nextBase }),
  );
}

/** Legacy installs stored neutral tone on companion base — move it to Standard voice. */
function migrateNeutralCompanionBaseToGlobal(
  env: Env,
  profile: AgentProfile,
): AgentProfile {
  if (profile.systemPrompt.trim() !== STANDARD_VOICE_DESCRIPTION.trim()) {
    return profile;
  }
  upsertPresetVoice(
    env,
    DEFAULT_STANDARD_VOICE_ID,
    STANDARD_VOICE_NAME,
    STANDARD_VOICE_DESCRIPTION,
  );
  return writeCompanion(
    env,
    AgentProfileSchema.parse({
      ...profile,
      systemPrompt: COMPANION_GLOBAL_BASE_PROMPT,
    }),
  );
}

function migrateDefaultMcpServerIds(
  env: Env,
  profile: AgentProfile,
): AgentProfile {
  if (profile.defaultMcpServerIds.length > 0) return profile;
  const enabled = new Set(
    listMcpServers(env)
      .filter((s) => s.enabled)
      .map((s) => s.id),
  );
  const nextIds = DEFAULT_COMPANION_MCP_SERVER_IDS.filter((id) =>
    enabled.has(id),
  );
  if (nextIds.length === 0) return profile;
  const next = AgentProfileSchema.parse({
    ...profile,
    defaultMcpServerIds: [...nextIds],
  });
  return writeCompanion(env, next);
}

function writeCompanion(env: Env, profile: AgentProfile): AgentProfile {
  mkdirSync(env.DATA_DIR, { recursive: true });
  writeFileSync(
    storePath(env.DATA_DIR),
    JSON.stringify(profile, null, 2),
    "utf8",
  );
  return profile;
}

export function getCompanion(env: Env): AgentProfile {
  const p = storePath(env.DATA_DIR);
  if (!existsSync(p)) return defaultProfile();
  const parsed = JSON.parse(readFileSync(p, "utf8"));
  const base = defaultProfile();
  const merged =
    typeof parsed === "object" && parsed !== null
      ? (() => {
          const raw = { ...(parsed as Record<string, unknown>) };
          delete raw.ragSeparateGuideFromBooks;
          const t = raw.temperature;
          if (typeof t === "number") {
            raw.temperature = Math.min(1, Math.max(0, t));
          }
          return { ...base, ...raw, id: DEFAULT_COMPANION.id };
        })()
      : base;
  let profile = AgentProfileSchema.parse(merged);
  profile = migrateCompanionSystemPromptToBase(env, profile);
  profile = migrateNeutralCompanionBaseToGlobal(env, profile);
  profile = migrateLegacyDisplayName(env, profile);
  return migrateDefaultMcpServerIds(env, profile);
}

export function patchCompanion(
  env: Env,
  patch: CompanionPatchRequest,
): AgentProfile {
  const current = getCompanion(env);
  const set = new Set(current.datasetIds);

  for (const id of patch.removeDatasetIds ?? []) set.delete(id);
  for (const id of patch.addDatasetIds ?? []) {
    if (getDatasetById(id)) set.add(id);
  }

  const next: AgentProfile = {
    ...current,
    datasetIds: [...set],
  };

  if (patch.name !== undefined) next.name = patch.name;
  if (patch.systemPrompt !== undefined) {
    next.systemPrompt = stripVoicePersonalityBlock(patch.systemPrompt);
  }
  if (patch.ragTopK !== undefined) next.ragTopK = patch.ragTopK;
  if (patch.temperature !== undefined) next.temperature = patch.temperature;
  if (patch.ragFocusDatasetIds !== undefined) {
    next.ragFocusDatasetIds = patch.ragFocusDatasetIds;
  }
  if (patch.ragExtraGroundingRules !== undefined) {
    next.ragExtraGroundingRules = patch.ragExtraGroundingRules;
  }
  if (patch.defaultMcpServerIds !== undefined) {
    const enabled = new Set(
      listMcpServers(env)
        .filter((s) => s.enabled)
        .map((s) => s.id),
    );
    next.defaultMcpServerIds = patch.defaultMcpServerIds.filter((id) =>
      enabled.has(id),
    );
  }

  return writeCompanion(env, AgentProfileSchema.parse(next));
}