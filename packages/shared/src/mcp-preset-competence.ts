import {
  DEFAULT_SEEDED_MCP_DELEGATION_SERVER_ID,
  DEFAULT_SEEDED_MCP_FETCH_SERVER_ID,
  DEFAULT_SEEDED_MCP_FILESYSTEM_SERVER_ID,
  DEFAULT_SEEDED_MCP_NEURAL_MEMORY_SERVER_ID,
  DEFAULT_SEEDED_MCP_SQLITE_SERVER_ID,
  DEFAULT_SEEDED_MCP_TODO_SERVER_ID,
} from "./mcp-defaults.js";

/** Signed competence ids for seeded MCP presets (`gen-competence-catalog.mjs`). */
export const MCP_PRESET_COMPETENCE = {
  filesystem: "bb.preset.filesystem.v1",
  sqlite: "bb.preset.sqlite.v1",
  fetch: "bb.preset.fetch.v1",
  neuralMemory: "bb.preset.neural-memory.v1",
  todo: "bb.preset.todo.v1",
  delegation: "bb.preset.delegation.v1",
} as const;

const SERVER_ID_TO_COMPETENCE: Record<string, string> = {
  [DEFAULT_SEEDED_MCP_FILESYSTEM_SERVER_ID]: MCP_PRESET_COMPETENCE.filesystem,
  [DEFAULT_SEEDED_MCP_SQLITE_SERVER_ID]: MCP_PRESET_COMPETENCE.sqlite,
  [DEFAULT_SEEDED_MCP_FETCH_SERVER_ID]: MCP_PRESET_COMPETENCE.fetch,
  [DEFAULT_SEEDED_MCP_NEURAL_MEMORY_SERVER_ID]:
    MCP_PRESET_COMPETENCE.neuralMemory,
  [DEFAULT_SEEDED_MCP_TODO_SERVER_ID]: MCP_PRESET_COMPETENCE.todo,
  [DEFAULT_SEEDED_MCP_DELEGATION_SERVER_ID]: MCP_PRESET_COMPETENCE.delegation,
};

export function competenceIdForSeededMcpServer(
  mcpServerId: string,
): string | undefined {
  return SERVER_ID_TO_COMPETENCE[mcpServerId];
}