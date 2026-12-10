/**
 * Registry of per-tool Big Brain digest modules.
 */
import type { ToolResultDigest } from "@big-brain/shared";
import { eraseDigestModule, type AnyBbToolDigestModule } from "./types.js";
import { createGenericDigestModule } from "./generic.js";
import { mcpFsDigestModule } from "./mcp-fs-digest.js";
import {
  todoListDigest,
  todoAddDigest,
  todoSetStatusDigest,
  todoRemoveDigest,
  memoryTodoListDigest,
  memoryTodoMutateDigest,
} from "./tools/todo_list.js";
import {
  memoryLedgerGetDigest,
  memoryLedgerAppendDigest,
  memoryCheckpointListDigest,
  memoryCheckpointGetDigest,
} from "./tools/memory_ledger_get.js";
import {
  delegationRequestTabDigest,
  delegationSubmitResultDigest,
  delegationGetDigest,
} from "./tools/delegation.js";
import { fetchDigest, createTimeDigest } from "./tools/fetch.js";
import {
  createSqliteDigest,
  SQLITE_DIGEST_TOOL_NAMES,
} from "./tools/sqlite.js";

export const MCP_FS_DIGEST_TOOL_NAMES = [
  "read_text_file",
  "read_file",
  "read_media_file",
  "read_multiple_files",
  "list_directory",
  "list_directory_with_sizes",
  "directory_tree",
  "search_files",
  "get_file_info",
  "list_allowed_directories",
  "write_file",
  "edit_file",
  "create_directory",
  "move_file",
  "copy_file",
] as const;

export const MCP_TIME_DIGEST_TOOL_NAMES = [
  "get_current_time",
  "convert_time",
  "get_time_ago",
] as const;

const MODULES: AnyBbToolDigestModule[] = [
  eraseDigestModule(todoListDigest),
  eraseDigestModule(todoAddDigest),
  eraseDigestModule(todoSetStatusDigest),
  eraseDigestModule(todoRemoveDigest),
  eraseDigestModule(memoryTodoListDigest),
  eraseDigestModule(memoryTodoMutateDigest),
  eraseDigestModule(memoryLedgerGetDigest),
  eraseDigestModule(memoryLedgerAppendDigest),
  eraseDigestModule(memoryCheckpointListDigest),
  eraseDigestModule(memoryCheckpointGetDigest),
  eraseDigestModule(delegationRequestTabDigest),
  eraseDigestModule(delegationSubmitResultDigest),
  eraseDigestModule(delegationGetDigest),
  eraseDigestModule(fetchDigest),
  ...MCP_FS_DIGEST_TOOL_NAMES.map((n) =>
    eraseDigestModule(mcpFsDigestModule(n)),
  ),
  ...MCP_TIME_DIGEST_TOOL_NAMES.map((n) =>
    eraseDigestModule(createTimeDigest(n)),
  ),
  ...SQLITE_DIGEST_TOOL_NAMES.map((n) =>
    eraseDigestModule(createSqliteDigest(n)),
  ),
];

export const BB_TOOL_DIGEST_MODULES: Record<string, AnyBbToolDigestModule> =
  Object.fromEntries(MODULES.map((m) => [m.toolName, m]));

export function bbDigestCatalogToolNames(): string[] {
  return Object.keys(BB_TOOL_DIGEST_MODULES);
}

export function ensureDigestModuleForTool(
  toolName: string,
): AnyBbToolDigestModule {
  const existing = BB_TOOL_DIGEST_MODULES[toolName];
  if (existing) return existing;
  const created = eraseDigestModule(createGenericDigestModule(toolName));
  BB_TOOL_DIGEST_MODULES[toolName] = created;
  return created;
}

export function bbDigestBuilderFor(
  toolName: string,
): ((body: Record<string, unknown>) => ToolResultDigest) | undefined {
  const mod = BB_TOOL_DIGEST_MODULES[toolName];
  return mod ? (body) => mod.buildDigest(body) : undefined;
}

export function bbDigestSummaryFor(
  toolName: string,
): ((digest: ToolResultDigest) => string) | undefined {
  const mod = BB_TOOL_DIGEST_MODULES[toolName];
  return mod ? (digest) => mod.summarizeDigest(digest) : undefined;
}
