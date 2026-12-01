import { randomUUID } from "node:crypto";
import type { NcpBenchArm, NcpETurnSummary } from "@big-brain/shared";
import { getDb } from "../db/init.js";

let metricsSchemaV2 = false;

export function ensureEcanTurnMetricsSchema(): void {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS ecan_turn_metrics (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      turn_index INTEGER NOT NULL,
      prompt_tokens INTEGER NOT NULL,
      output_tokens INTEGER,
      forward_passes INTEGER NOT NULL,
      energy_proxy REAL NOT NULL,
      compiler TEXT,
      assurance_profile TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ecan_metrics_session
      ON ecan_turn_metrics (session_id, turn_index);
  `);
  if (!metricsSchemaV2) {
    try {
      db.exec(`ALTER TABLE ecan_turn_metrics ADD COLUMN ncp_bench_arm TEXT`);
    } catch {
      /* column exists */
    }
    metricsSchemaV2 = true;
  }
}

function nextTurnIndexForMetrics(sessionId: string): number {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT COALESCE(MAX(turn_index), -1) AS max_idx FROM ecan_turn_metrics WHERE session_id = ?`,
    )
    .get(sessionId) as { max_idx: number };
  return row.max_idx + 1;
}

export function recordEcanTurnMetrics(input: {
  sessionId: string;
  ncpE: NcpETurnSummary;
  compiler?: "orchestrator" | "p0";
  assuranceProfile: string;
  ncpBenchArm?: NcpBenchArm;
}): void {
  ensureEcanTurnMetricsSchema();
  const turnIndex = nextTurnIndexForMetrics(input.sessionId);
  const db = getDb();
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO ecan_turn_metrics (
      id, session_id, turn_index, prompt_tokens, output_tokens,
      forward_passes, energy_proxy, compiler, assurance_profile, ncp_bench_arm, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    randomUUID(),
    input.sessionId,
    turnIndex,
    input.ncpE.estimatedPromptTokens,
    input.ncpE.estimatedOutputTokens ?? null,
    input.ncpE.forwardPasses,
    input.ncpE.energyProxy,
    input.compiler ?? null,
    input.assuranceProfile,
    input.ncpBenchArm ?? null,
    createdAt,
  );
}

export type EcanTurnMetricRow = {
  sessionId: string;
  turnIndex: number;
  promptTokens: number;
  outputTokens: number | null;
  forwardPasses: number;
  energyProxy: number;
  compiler: string | null;
  assuranceProfile: string;
  ncpBenchArm: string | null;
  createdAt: string;
};

export function listEcanTurnMetrics(
  sessionId?: string,
  limit = 50,
): EcanTurnMetricRow[] {
  ensureEcanTurnMetricsSchema();
  const db = getDb();
  const stmt = sessionId
    ? db.prepare(
        `SELECT session_id, turn_index, prompt_tokens, output_tokens, forward_passes,
                energy_proxy, compiler, assurance_profile, ncp_bench_arm, created_at
         FROM ecan_turn_metrics WHERE session_id = ?
         ORDER BY turn_index DESC LIMIT ?`,
      )
    : db.prepare(
        `SELECT session_id, turn_index, prompt_tokens, output_tokens, forward_passes,
                energy_proxy, compiler, assurance_profile, ncp_bench_arm, created_at
         FROM ecan_turn_metrics ORDER BY created_at DESC LIMIT ?`,
      );
  const rows = (sessionId
    ? stmt.all(sessionId, limit)
    : stmt.all(limit)) as Array<{
    session_id: string;
    turn_index: number;
    prompt_tokens: number;
    output_tokens: number | null;
    forward_passes: number;
    energy_proxy: number;
    compiler: string | null;
    assurance_profile: string;
    ncp_bench_arm: string | null;
    created_at: string;
  }>;
  return rows.map((r) => ({
    sessionId: r.session_id,
    turnIndex: r.turn_index,
    promptTokens: r.prompt_tokens,
    outputTokens: r.output_tokens,
    forwardPasses: r.forward_passes,
    energyProxy: r.energy_proxy,
    compiler: r.compiler,
    assuranceProfile: r.assurance_profile,
    ncpBenchArm: r.ncp_bench_arm,
    createdAt: r.created_at,
  }));
}

export function summarizeNcpE(rows: EcanTurnMetricRow[]): {
  turnCount: number;
  totalEnergyProxy: number;
  avgPromptTokens: number;
  avgForwardPasses: number;
} {
  if (rows.length === 0) {
    return {
      turnCount: 0,
      totalEnergyProxy: 0,
      avgPromptTokens: 0,
      avgForwardPasses: 0,
    };
  }
  const turnCount = rows.length;
  const totalEnergyProxy = rows.reduce((s, r) => s + r.energyProxy, 0);
  const avgPromptTokens =
    rows.reduce((s, r) => s + r.promptTokens, 0) / turnCount;
  const avgForwardPasses =
    rows.reduce((s, r) => s + r.forwardPasses, 0) / turnCount;
  return { turnCount, totalEnergyProxy, avgPromptTokens, avgForwardPasses };
}