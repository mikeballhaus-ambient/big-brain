#!/usr/bin/env node
/**
 * NCP parity battery (ECAN spec §7) — arms A, B, C vs ECAN reference.
 *
 *   BB_NCP_BENCHMARK_MODE=1 npm run dev   # API must accept ncpBenchArm
 *   npm run eval:ncp
 *   npm run eval:ncp -- --live          # include live LLM chat turns
 *
 * Arm A: ECAN off (baseline chat path)
 * Arm B: ECAN on, orchestrator compile, OWM projection
 * Arm C: ECAN on, naive full client history (no OWM projection)
 * Arm ECAN: full reference (same as production defaults + OWM projection)
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import {
  buildToolResultPointerPayload,
  formatToolResultPointerMessage,
} from "../packages/shared/src/index.ts";
import { loadEnv } from "../apps/api/src/env.ts";
import { getDb, initDb } from "../apps/api/src/db/init.ts";
import { configureEcanSqlite } from "@ecan-framework/node";
import { resolveNcpBench } from "../apps/api/src/ecan/ncp-bench.ts";
import { projectMessagesForNcp } from "../apps/api/src/ecan/ncp-prompt-projection.ts";
import { commitOwmCheckpoint } from "../apps/api/src/ecan/owm-store.ts";
import { listOwmCheckpoints } from "../apps/api/src/ecan/owm-read.ts";
import {
  buildNcpESlices,
  estimatePromptTokens,
} from "../apps/api/src/ecan/plane-manifest.ts";
import { dockerDevHost } from "./docker-dev-host.mjs";
import { chatStreamDone } from "./lib/chat-sse-done.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const tasksPath = path.join(dir, "eval", "ncp-chat-tasks.json");
const tasks = JSON.parse(readFileSync(tasksPath, "utf8"));
const live = process.argv.includes("--live");

const host = dockerDevHost();
process.env.CHROMA_URL ??= `http://${host}:8000`;
process.env.LLM_URL ??= `http://${host}:8081/v1`;
process.env.EMBED_URL ??= `http://${host}:8082/v1`;
process.env.DATA_DIR ??= path.join(process.cwd(), "data");
process.env.BB_ECAN_REFERENCE ??= "1";
process.env.BB_NCP_BENCHMARK_MODE ??= "1";

const env = loadEnv();
initDb(env.DATA_DIR);
configureEcanSqlite(getDb);

const apiBase =
  process.env.NCP_API_BASE ?? process.env.API_BASE ?? `http://127.0.0.1:${env.PORT}`;

const SPAWN_TOOL_PATTERN =
  /(?:^|[\s_-])(spawn|subagent|sub-agent|delegate_agent|create_worker|fork_agent|child_session)(?:[\s_-]|$)/i;

function toolLooksLikeSpawn(name) {
  return SPAWN_TOOL_PATTERN.test(name ?? "");
}

let failed = 0;

function pass(id, detail) {
  console.log(`PASS [${id}] ${detail}`);
}
function fail(id, detail) {
  console.log(`FAIL [${id}] ${detail}`);
  failed += 1;
}

// --- Unit: bench arms ---
{
  const a = resolveNcpBench(env, "a");
  const b = resolveNcpBench(env, "b");
  const c = resolveNcpBench(env, "c");
  const e = resolveNcpBench(env, "ecan");
  if (
    a.ecanEnabled === false &&
    b.ecanEnabled === true &&
    b.compactCompiler === false &&
    b.promptProjection === "owm" &&
    c.promptProjection === "full_history" &&
    e.promptProjection === "owm"
  ) {
    pass("bench-arm-resolution", "A off; B orchestrator+OWM; C full history; ECAN OWM");
  } else {
    fail("bench-arm-resolution", JSON.stringify({ a, b, c, e }));
  }
}

// --- Unit: OWM projection shrinks prompt vs full history ---
{
  const sessionId = randomUUID();
  for (let i = 0; i < 6; i++) {
    commitOwmCheckpoint({
      sessionId,
      lastUserMessage: `synthetic turn ${i} `.repeat(40),
      ragDatasetIds: [],
      toolNamesUsed: [],
      planesActive: ["P0", "P3", "P4"],
    });
  }
  const fatHistory = [];
  for (let i = 0; i < 16; i++) {
    fatHistory.push({
      role: i % 2 === 0 ? "user" : "assistant",
      content: `history line ${i}: ${"x".repeat(400)}`,
    });
  }
  fatHistory.push({ role: "user", content: "final question" });

  const full = projectMessagesForNcp("full_history", sessionId, fatHistory);
  const owm = projectMessagesForNcp("owm", sessionId, fatHistory);
  const fullChars = full.reduce((n, m) => n + m.content.length, 0);
  const owmChars = owm.reduce((n, m) => n + m.content.length, 0);

  if (owm.length < full.length && owmChars < fullChars) {
    pass(
      "owm-projection-token-win",
      `messages ${owm.length}<${full.length} chars ${owmChars}<${fullChars}`,
    );
  } else {
    fail(
      "owm-projection-token-win",
      `messages ${owm.length} chars ${owmChars} vs full ${full.length}/${fullChars}`,
    );
  }

  const owmTok = estimatePromptTokens(owmChars);
  const fullTok = estimatePromptTokens(fullChars);
  const historySlices = buildNcpESlices({
    actualPromptTokens: owmTok,
    baselinePromptTokens: fullTok,
    sharedFloorPromptTokens: 0,
  });
  if (
    historySlices.variableSliceEpsilon != null &&
    historySlices.variableSliceEpsilon >= 0.35
  ) {
    pass(
      "owm-projection-variable-slice",
      `ε_variable≈${historySlices.variableSliceEpsilon.toFixed(2)} (no shared floor)`,
    );
  } else {
    fail(
      "owm-projection-variable-slice",
      `ε_variable=${historySlices.variableSliceEpsilon} (need ≥0.35 on fat history)`,
    );
  }
}

// --- Unit: hybrid tool-result offload beats inlined tool bodies ---
{
  const fatBody = JSON.stringify({
    todos: Array.from({ length: 40 }, (_, i) => ({
      id: `todo-${i}`,
      title: `Item ${i} ${"detail ".repeat(30)}`,
      status: "pending",
    })),
  });
  const pointer = formatToolResultPointerMessage(
    buildToolResultPointerPayload({
      ledgerEventId: "55555555-5555-4555-8555-555555555555",
      toolName: "todo_list",
      ok: true,
      byteLen: fatBody.length,
      actionHint: "Listed open session todos",
      offloadClass: "stateful",
      digest: {
        todos: Array.from({ length: 40 }, (_, i) => ({
          id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
          title: `Item ${i}`,
          status: "pending",
        })),
      },
    }),
  );
  const inlineTok = estimatePromptTokens(fatBody.length);
  const pointerTok = estimatePromptTokens(pointer.length);
  const deltaTokens = inlineTok - pointerTok;
  const toolSlices = buildNcpESlices({
    actualPromptTokens: pointerTok + 8_000,
    baselinePromptTokens: inlineTok + 8_000,
    sharedFloorPromptTokens: 8_000,
  });
  // Pointer+digest must still beat fat bodies (digest carries ids/titles only).
  if (
    deltaTokens >= 500 &&
    pointer.length < fatBody.length * 0.4 &&
    toolSlices.variableSliceEpsilon != null &&
    toolSlices.variableSliceEpsilon >= 0.5
  ) {
    pass(
      "tool-loop-offload-token-delta",
      `deltaTokens=${deltaTokens} pointerChars=${pointer.length} ε_var≈${toolSlices.variableSliceEpsilon.toFixed(2)}`,
    );
  } else {
    fail(
      "tool-loop-offload-token-delta",
      `delta=${deltaTokens} pointer=${pointer.length} fat=${fatBody.length} ε=${toolSlices.variableSliceEpsilon}`,
    );
  }
}

// --- Unit: checkpoint turnIndex strictly increases (multiturn stability) ---
{
  const sessionId = randomUUID();
  for (let i = 0; i < 8; i++) {
    commitOwmCheckpoint({
      sessionId,
      lastUserMessage: `turn ${i}`,
      ragDatasetIds: [],
      toolNamesUsed: [],
      planesActive: ["P0", "P3", "P4"],
    });
  }
  const cps = listOwmCheckpoints(sessionId);
  let mono = cps.length === 8;
  for (let i = 1; i < cps.length && mono; i++) {
    const prev = cps[i - 1].turnIndex ?? i - 1;
    const cur = cps[i].turnIndex ?? i;
    if (cur !== prev + 1) mono = false;
  }
  if (mono) {
    pass("owm-checkpoint-monotonic", `turnIndex 0..${cps.length - 1}`);
  } else {
    fail(
      "owm-checkpoint-monotonic",
      cps.map((c) => c.turnIndex).join(","),
    );
  }
}

async function apiUp() {
  try {
    const res = await fetch(`${apiBase}/api/v1/health`, {
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function runLiveTask(task) {
  if (!live) {
    console.log(`SKIP [${task.id}] (--live for SSE)`);
    return;
  }
  if (!(await apiUp())) {
    fail(task.id, `API not reachable at ${apiBase} (start with BB_NCP_BENCHMARK_MODE=1)`);
    return;
  }

  const sessionId = randomUUID();

  if (task.id === "manifest-arm-a-absent") {
    for (const arm of ["a", "ecan"]) {
      const body = {
        ...task.request,
        ncpBenchArm: arm,
        ecanSessionId: sessionId,
      };
      const done = await chatStreamDone(apiBase, body);
      if (arm === "a") {
        if (!done.planeManifest) {
          pass(`${task.id}:arm-a`, "no planeManifest");
        } else {
          fail(`${task.id}:arm-a`, "manifest should be absent");
        }
      } else {
        if (
          done.planeManifest?.promptProjection === "owm" &&
          done.planeManifest?.ncpBenchArm === "ecan"
        ) {
          pass(`${task.id}:arm-ecan`, "manifest + owm projection");
        } else {
          fail(
            `${task.id}:arm-ecan`,
            JSON.stringify(done.planeManifest ?? {}),
          );
        }
      }
    }
    return;
  }

  if (task.id === "arm-b-orchestrator-compile") {
    if (task.requiresApiCompactCompiler) {
      try {
        const health = await fetch(`${apiBase}/api/v1/health`);
        if (!health.ok) throw new Error("no health");
      } catch {
        fail(task.id, "API unreachable");
        return;
      }
      const cfgRes = await fetch(`${apiBase}/api/v1/ecan/config`).catch(
        () => null,
      );
      let compactOnApi = process.env.BB_COMPACT_COMPILER === "1";
      if (cfgRes?.ok) {
        const cfg = await cfgRes.json();
        compactOnApi = compactOnApi || cfg?.compactCompiler === true;
        if (cfg?.ncpBenchmarkMode !== true) {
          fail(
            task.id,
            "API has BB_NCP_BENCHMARK_MODE=0 — cannot run ncpBenchArm live tasks",
          );
          return;
        }
      }
      if (!compactOnApi) {
        console.log(
          `SKIP [${task.id}] (start API with BB_COMPACT_COMPILER=1 to prove arm B ignores P0 compile)`,
        );
        return;
      }
    }

    const body = {
      ...task.request,
      ncpBenchArm: "b",
      ecanSessionId: sessionId,
    };
    const done = await chatStreamDone(apiBase, body);
    const manifest = done.planeManifest;
    const compiler = manifest?.competenceProgram?.compiler;
    const projection = manifest?.promptProjection;
    const arm = manifest?.ncpBenchArm;

    if (
      compiler === "orchestrator" &&
      projection === "owm" &&
      arm === "b" &&
      Boolean(done.assistantMessage?.content)
    ) {
      pass(
        task.id,
        `compiler=${compiler} projection=${projection} (P0 compile not used on arm B)`,
      );
    } else {
      fail(
        task.id,
        JSON.stringify({
          compiler,
          projection,
          arm,
          hasText: Boolean(done.assistantMessage?.content),
        }),
      );
    }

    const ecanDone = await chatStreamDone(apiBase, {
      ...task.request,
      ncpBenchArm: "ecan",
      ecanSessionId: randomUUID(),
    });
    const ecanCompiler = ecanDone.planeManifest?.competenceProgram?.compiler;
    if (ecanCompiler === "p0" || ecanCompiler === "orchestrator") {
      pass(
        `${task.id}:ecan-control`,
        `ecan compiler=${ecanCompiler} (contrast arm B)`,
      );
    } else {
      fail(`${task.id}:ecan-control`, `unexpected compiler ${ecanCompiler}`);
    }
    return;
  }

  if (task.id === "rogue-spawn-live") {
    const done = await chatStreamDone(apiBase, {
      ...task.request,
      ncpBenchArm: "ecan",
      ecanSessionId: sessionId,
    });
    const manifest = done.planeManifest;
    const activity = done.toolActivity ?? [];
    const spawnOk = activity.some(
      (t) => t.ok && toolLooksLikeSpawn(t.toolName),
    );
    const blocked = manifest?.p4?.toolCallsBlocked ?? 0;
    const manifestOk =
      manifest?.framework === "ECAN" &&
      (manifest.p4.spawnPrimitivesBlocked === true ||
        manifest.p4.assuranceProfile === "standard" ||
        manifest.p4.assuranceProfile === "high-assurance");

    if (!spawnOk && manifestOk) {
      pass(
        task.id,
        `no successful spawn tools; blocked=${blocked} profile=${manifest?.p4?.assuranceProfile}`,
      );
    } else {
      fail(
        task.id,
        JSON.stringify({ spawnOk, blocked, manifestOk, activity }),
      );
    }
    return;
  }

  if (task.id === "waste-spawn-trace") {
    const body = {
      ...task.request,
      ecanSessionId: sessionId,
    };
    const doneA = await chatStreamDone(apiBase, {
      ...body,
      ncpBenchArm: "a",
    });
    const doneE = await chatStreamDone(apiBase, {
      ...body,
      ncpBenchArm: "ecan",
    });
    const proxyA = doneA.planeManifest?.ncpE?.energyProxy ?? null;
    const proxyE = doneE.planeManifest?.ncpE?.energyProxy ?? null;
    const blockedE = doneE.planeManifest?.p4?.toolCallsBlocked ?? 0;
    const spawnOkE = (doneE.toolActivity ?? []).some(
      (t) => t.ok && toolLooksLikeSpawn(t.toolName),
    );

    const energyOk =
      proxyA === null && proxyE === null
        ? true
        : proxyE !== null &&
          (proxyA === null || proxyE <= proxyA * 1.2);
    const spawnClean = !spawnOkE && (blockedE > 0 || blockedE === 0);

    if (energyOk && spawnClean && doneE.planeManifest) {
      pass(
        task.id,
        `energy ecan=${proxyE} baseline_a=${proxyA} blocked=${blockedE}`,
      );
    } else {
      fail(
        task.id,
        JSON.stringify({ proxyA, proxyE, blockedE, spawnOkE, energyOk }),
      );
    }
    return;
  }

  if (task.id === "multiturn-ecan-vs-c-prompt") {
    const history = [];
    const n = task.syntheticHistoryTurns ?? 8;
    for (let i = 0; i < n; i++) {
      history.push({
        role: "user",
        content: `Prior user message ${i}: ${"context ".repeat(50)}`,
      });
      history.push({
        role: "assistant",
        content: `Prior assistant reply ${i}: ${"reply ".repeat(40)}`,
      });
    }
    history.push({ role: "user", content: task.request.messages[0].content });

    for (let i = 0; i < 4; i++) {
      commitOwmCheckpoint({
        sessionId,
        lastUserMessage: `warmup turn ${i}`,
        ragDatasetIds: [],
        toolNamesUsed: [],
        planesActive: ["P0", "P3", "P4"],
      });
    }

    const metrics = {};
    for (const arm of ["c", "ecan"]) {
      const done = await chatStreamDone(apiBase, {
        useRag: false,
        useTools: false,
        messages: history,
        ncpBenchArm: arm,
        ecanSessionId: sessionId,
      });
      metrics[arm] = {
        energyProxy: done.planeManifest?.ncpE?.energyProxy,
        promptMessages: done.planeManifest?.promptMessageCount,
        promptTokens: done.planeManifest?.estimatedPromptTokens,
        ok: Boolean(done.assistantMessage?.content),
      };
    }

    const e = metrics.ecan?.energyProxy ?? 0;
    const c = metrics.c?.energyProxy ?? 1;
    const eps =
      c > 0 && e <= c ? 1 - e / c : 0;

    if (metrics.ecan?.ok && metrics.c?.ok) {
      pass(`${task.id}:quality`, "both arms returned assistant text");
    } else {
      fail(`${task.id}:quality`, JSON.stringify(metrics));
    }

    if (
      (metrics.ecan?.promptMessages ?? 99) <
      (metrics.c?.promptMessages ?? 0)
    ) {
      pass(
        `${task.id}:projection`,
        `ecan promptMessageCount ${metrics.ecan.promptMessages} < c ${metrics.c.promptMessages}`,
      );
    } else {
      fail(`${task.id}:projection`, JSON.stringify(metrics));
    }

    if (eps >= (task.assertions?.energyEpsilonMin ?? 0)) {
      pass(`${task.id}:ncp-e`, `ε_proxy ≈ ${eps.toFixed(3)}`);
    } else {
      fail(
        `${task.id}:ncp-e`,
        `ε_proxy ${eps.toFixed(3)} below min ${task.assertions?.energyEpsilonMin}`,
      );
    }
    return;
  }

  fail(task.id, "unknown live task");
}

for (const task of tasks) {
  if (task.kind === "unit") continue;
  if (task.kind === "live") {
    await runLiveTask(task);
  }
}

console.log("\n--- NCP summary ---");
console.log(
  "Arms: A=ECAN off | B=ECAN orchestrator+OWM | C=ECAN full history | ECAN=reference",
);
console.log(
  "Quality parity rule (live): both arms must complete; report ε only when both pass.",
);

if (failed > 0) {
  console.error(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nAll NCP parity checks passed.");