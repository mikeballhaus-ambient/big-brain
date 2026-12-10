import type {
  EcanEffectiveConfig,
  EcanLabSettings,
  NcpBenchArm,
  SessionJudgeHold,
} from "@big-brain/shared";

export type EcanLabResponse = {
  stored: EcanLabSettings;
  effective: EcanEffectiveConfig;
};

export async function fetchEcanLab(): Promise<EcanLabResponse | null> {
  const res = await fetch("/api/v1/ecan/lab");
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`ecan/lab ${res.status}`);
  return res.json() as Promise<EcanLabResponse>;
}

export async function resetEcanLab(): Promise<EcanLabResponse> {
  const res = await fetch("/api/v1/ecan/lab", { method: "DELETE" });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ecan/lab DELETE ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<EcanLabResponse>;
}

export async function patchEcanLab(
  patch: EcanLabSettings,
): Promise<EcanLabResponse> {
  const res = await fetch("/api/v1/ecan/lab", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ecan/lab PATCH ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<EcanLabResponse>;
}

export async function fetchEcanEffective(): Promise<EcanEffectiveConfig | null> {
  const res = await fetch("/api/v1/ecan/effective");
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`ecan/effective ${res.status}`);
  return res.json() as Promise<EcanEffectiveConfig>;
}

export type ChatPromptDebugResponse = {
  text: string;
  truncated?: boolean;
  owmSection?: string;
  projectedUserMessages?: string[];
};

export async function fetchChatPromptDebug(
  sessionId: string,
  turnId: string,
): Promise<ChatPromptDebugResponse> {
  const res = await fetch(
    `/api/v1/ecan/sessions/${encodeURIComponent(sessionId)}/prompt-debug/${encodeURIComponent(turnId)}`,
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`prompt-debug ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<ChatPromptDebugResponse>;
}

export const NCP_BENCH_ARM_LABELS: Record<NcpBenchArm, string> = {
  a: "Arm A — ECAN off (baseline)",
  b: "Arm B — orchestrator + OWM",
  c: "Arm C — full history",
  ecan: "ECAN reference",
};

export type NcpReportSummary = {
  turnCount: number;
  totalEnergyProxy: number;
  avgPromptTokens: number;
  avgForwardPasses: number;
};

export type NcpTurnMetricRow = {
  sessionId: string;
  turnIndex: number;
  promptTokens: number;
  outputTokens: number;
  forwardPasses: number;
  energyProxy: number;
  compiler: string | null;
  assuranceProfile: string;
  createdAt: string;
};

export type NcpReportResponse = {
  framework: string;
  specVersion: string;
  sessionId?: string;
  summary: NcpReportSummary;
  turns: NcpTurnMetricRow[];
};

export type OwmCheckpointsResponse = {
  sessionId: string;
  checkpoints: import("@big-brain/shared").OwmCheckpoint[];
};

export type OwmRollupRow = {
  fromTurnIndex: number;
  toTurnIndex: number;
  summaryText: string;
  createdAt: string;
};

export type OwmRollupsResponse = {
  sessionId: string;
  rollups: OwmRollupRow[];
};

export async function fetchSessionJudgeHolds(
  sessionId: string,
): Promise<{ sessionId: string; holds: SessionJudgeHold[] }> {
  const res = await fetch(
    `/api/v1/ecan/sessions/${encodeURIComponent(sessionId)}/judge-holds`,
  );
  if (res.status === 404) {
    return { sessionId, holds: [] };
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`session judge holds ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<{ sessionId: string; holds: SessionJudgeHold[] }>;
}

export async function continueSessionJudgeHold(
  sessionId: string,
  holdId: string,
): Promise<{ hold: SessionJudgeHold | null }> {
  const res = await fetch(
    `/api/v1/ecan/sessions/${encodeURIComponent(sessionId)}/judge-holds/${encodeURIComponent(holdId)}/continue`,
    { method: "POST" },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`continue hold ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<{ hold: SessionJudgeHold | null }>;
}

export async function fetchOwmRollups(
  sessionId: string,
): Promise<OwmRollupsResponse> {
  const res = await fetch(
    `/api/v1/ecan/sessions/${encodeURIComponent(sessionId)}/rollups`,
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ecan rollups ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<OwmRollupsResponse>;
}

export type OwmTodosResponse = {
  sessionId: string;
  todos: import("@big-brain/shared").OwmTodo[];
};

export type OwmLedgerResponse = {
  sessionId: string;
  events: import("@big-brain/shared").OwmLedgerEvent[];
};

export type OwmTurnTraceResponse = {
  sessionId: string;
  turnIndex: number;
  checkpoint: import("@big-brain/shared").OwmCheckpoint | null;
  todoDelta: {
    created: import("@big-brain/shared").OwmTodo[];
    updated: import("@big-brain/shared").OwmTodo[];
  };
  todos: import("@big-brain/shared").OwmTodo[];
  ledger: import("@big-brain/shared").OwmLedgerEvent[];
  turnCount: number;
};

export async function fetchOwmCheckpoints(
  sessionId: string,
): Promise<OwmCheckpointsResponse> {
  const res = await fetch(
    `/api/v1/ecan/sessions/${encodeURIComponent(sessionId)}/checkpoints`,
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ecan/checkpoints ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<OwmCheckpointsResponse>;
}

export async function fetchOwmTodos(sessionId: string): Promise<OwmTodosResponse> {
  const { fetchSessionTodos } = await import("@/api/session-todos");
  const data = await fetchSessionTodos(sessionId);
  return { sessionId: data.sessionId, todos: data.todos };
}

export async function fetchOwmLedger(
  sessionId: string,
  limit = 100,
): Promise<OwmLedgerResponse> {
  const res = await fetch(
    `/api/v1/ecan/sessions/${encodeURIComponent(sessionId)}/ledger?limit=${limit}`,
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ecan/ledger ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<OwmLedgerResponse>;
}

export async function fetchOwmTurnTrace(
  sessionId: string,
  turnIndex: number,
): Promise<OwmTurnTraceResponse> {
  const res = await fetch(
    `/api/v1/ecan/sessions/${encodeURIComponent(sessionId)}/turns/${turnIndex}/trace`,
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ecan/trace ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<OwmTurnTraceResponse>;
}

export type CompetenceCatalogResponse = {
  version: number;
  mcpServers: Array<{
    mcpServerId: string;
    name: string;
    competenceId: string;
  }>;
  datasets: Array<{
    datasetId: string;
    name: string;
    competenceId: string;
  }>;
  programTemplates: Array<{
    competenceId: string;
    name: string;
    template: import("@big-brain/shared").CompetenceProgramTemplate;
  }>;
};

export async function fetchCompetenceCatalog(): Promise<CompetenceCatalogResponse> {
  const res = await fetch("/api/v1/ecan/competence-catalog");
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ecan/competence-catalog ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<CompetenceCatalogResponse>;
}

export async function upsertProgramTemplate(
  body: import("@big-brain/shared").ProgramTemplateUpsertBody,
  edit: boolean,
): Promise<void> {
  if (edit && !body.competenceId) {
    throw new Error("Missing template reference for edit");
  }
  const url = edit
    ? `/api/v1/ecan/competence-catalog/program-templates/${encodeURIComponent(body.competenceId!)}`
    : "/api/v1/ecan/competence-catalog/program-templates";
  const res = await fetch(url, {
    method: edit ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`program template ${res.status}: ${text.slice(0, 300)}`);
  }
}

export async function upsertMcpCatalogRow(
  body: import("@big-brain/shared").McpCatalogUpsertBody,
  edit: boolean,
  competenceId?: string,
): Promise<void> {
  const url = edit
    ? `/api/v1/ecan/competence-catalog/mcp-servers/${encodeURIComponent(competenceId!)}`
    : "/api/v1/ecan/competence-catalog/mcp-servers";
  const res = await fetch(url, {
    method: edit ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(
      edit ? { name: body.name } : { name: body.name, mcpServerId: body.mcpServerId },
    ),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`MCP catalog ${res.status}: ${text.slice(0, 300)}`);
  }
}

export async function deleteMcpCatalogRow(competenceId: string): Promise<void> {
  const res = await fetch(
    `/api/v1/ecan/competence-catalog/mcp-servers/${encodeURIComponent(competenceId)}`,
    { method: "DELETE" },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`delete MCP catalog ${res.status}: ${text.slice(0, 200)}`);
  }
}

export async function upsertDatasetCatalogRow(
  body: import("@big-brain/shared").DatasetCatalogUpsertBody,
  edit: boolean,
  competenceId?: string,
): Promise<void> {
  const url = edit
    ? `/api/v1/ecan/competence-catalog/datasets/${encodeURIComponent(competenceId!)}`
    : "/api/v1/ecan/competence-catalog/datasets";
  const res = await fetch(url, {
    method: edit ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(
      edit ? { name: body.name } : { name: body.name, datasetId: body.datasetId },
    ),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`dataset catalog ${res.status}: ${text.slice(0, 300)}`);
  }
}

export async function deleteDatasetCatalogRow(competenceId: string): Promise<void> {
  const res = await fetch(
    `/api/v1/ecan/competence-catalog/datasets/${encodeURIComponent(competenceId)}`,
    { method: "DELETE" },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`delete dataset catalog ${res.status}: ${text.slice(0, 200)}`);
  }
}

export async function deleteProgramTemplate(competenceId: string): Promise<void> {
  const res = await fetch(
    `/api/v1/ecan/competence-catalog/program-templates/${encodeURIComponent(competenceId)}`,
    { method: "DELETE" },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`delete template ${res.status}: ${text.slice(0, 200)}`);
  }
}

export function programTemplateSelectOptions(
  catalog: CompetenceCatalogResponse,
): Array<{ label: string; value: string }> {
  return catalog.programTemplates.map((t) => ({
    label: t.name,
    value: t.competenceId,
  }));
}

export async function fetchNcpReport(options?: {
  sessionId?: string;
  limit?: number;
  assuranceProfile?: string;
  compiler?: string;
}): Promise<NcpReportResponse> {
  const params = new URLSearchParams();
  if (options?.sessionId) params.set("sessionId", options.sessionId);
  if (options?.limit != null) params.set("limit", String(options.limit));
  if (options?.assuranceProfile) params.set("assuranceProfile", options.assuranceProfile);
  if (options?.compiler) params.set("compiler", options.compiler);
  const q = params.toString();
  const res = await fetch(`/api/v1/ecan/ncp/report${q ? `?${q}` : ""}`);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ecan/ncp/report ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<NcpReportResponse>;
}