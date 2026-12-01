#!/usr/bin/env node
/**
 * Create draft Train voices from presets + optionally apply one personality to the agent.
 *
 *   npm run seed:personalities
 *   SAMPLE_PERSONALITY=storyteller npm run seed:personalities
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createSeedClient } from "./lib/seed-api.mjs";

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const apiBase =
  process.env.SEED_API_BASE ?? process.env.API_BASE ?? "http://127.0.0.1:4101";

const presetsDoc = JSON.parse(
  readFileSync(path.join(repoRoot, "fixtures/personalities/presets.json"), "utf8"),
);

/**
 * @param {ReturnType<typeof createSeedClient>} client
 * @param {string | undefined} presetIdOverride
 */
export async function applyPersonalityPreset(client, presetIdOverride) {
  const registry = await client.apiJson("GET", "/api/v1/voices");
  const existingNames = new Set(registry.voices.map((v) => v.name));

  for (const preset of presetsDoc.presets) {
    if (existingNames.has(preset.name)) {
      console.log("  voice exists, skip:", preset.name);
      continue;
    }
    const created = await client.apiJson("POST", "/api/v1/voices", {
      name: preset.name,
    });
    const voice = created.voice;
    const description = `${preset.tagline}\n\n${preset.description}`;
    await client.apiJson("PATCH", `/api/v1/voices/${voice.id}`, {
      description,
    });
    if (preset.trainingSeedFile) {
      const seedPath = path.join(repoRoot, preset.trainingSeedFile);
      try {
        const jsonl = readFileSync(seedPath, "utf8").trim();
        if (jsonl) {
          await client.apiJson("POST", `/api/v1/voices/${voice.id}/examples`, {
            jsonl: `${jsonl}\n`,
          });
          console.log("  training seed:", preset.trainingSeedFile);
        }
      } catch (err) {
        console.warn("  training seed skipped:", err instanceof Error ? err.message : err);
      }
    }
    console.log("  created draft voice:", preset.name, voice.id);
  }

  const presetId =
    presetIdOverride?.trim() || process.env.SAMPLE_PERSONALITY?.trim() || null;

  if (!presetId) {
    await client.apiJson("POST", "/api/v1/voices/use-default");
    console.log(
      "\nActive personality: Standard voice (set SAMPLE_PERSONALITY=storyteller to activate a sample preset).",
    );
    return;
  }

  const preset = presetsDoc.presets.find((p) => p.id === presetId);
  if (!preset) {
    console.warn("Unknown personality preset:", presetId);
    return;
  }

  const voice = (
    await client.apiJson("GET", "/api/v1/voices")
  ).voices.find((v) => v.name === preset.name);
  if (!voice) {
    console.warn("Personality voice missing after seed:", preset.name);
    return;
  }
  await client.apiJson("POST", `/api/v1/voices/${voice.id}/activate`);
  console.log("\nActivated personality preset:", preset.name, `(${preset.id})`);
}

async function main() {
  const health = await fetch(`${apiBase}/api/v1/health`);
  if (!health.ok) {
    console.error(`API not reachable at ${apiBase} — start npm run dev first.`);
    process.exit(2);
  }
  const client = createSeedClient(apiBase);
  await applyPersonalityPreset(client);
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}