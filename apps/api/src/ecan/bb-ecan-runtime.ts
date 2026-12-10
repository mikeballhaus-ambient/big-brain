/**
 * Process-scoped ECAN runtime + tool registry for Big Brain (reference host).
 */
import {
  buildDigestForTool,
  createEcanRuntime,
  createToolRegistry,
  registerTool,
  stripServerPrefix,
  defaultToolSurfaceAdapter,
  type EcanRuntime,
  type RegisteredTool,
  type ToolRegistry,
  type ToolSurfaceAdapter,
} from "@big-brain/shared";
import {
  BB_TOOL_DIGEST_MODULES,
  bbDigestCatalogToolNames,
  ensureDigestModuleForTool,
} from "./tool-digests/catalog.js";
import { asRegistryDigest } from "./tool-digests/types.js";
import { ecanAssurancePolicy } from "./p4-audit.js";
import type { Env } from "../env.js";

const PATH_TOOLS = new Set([
  ...[
    "read_text_file",
    "read_file",
    "read_media_file",
    "read_multiple_files",
    "list_directory",
    "list_directory_with_sizes",
    "directory_tree",
    "search_files",
    "get_file_info",
    "write_file",
    "edit_file",
    "create_directory",
    "move_file",
    "copy_file",
    "hash_file",
  ],
]);
const URL_TOOLS = new Set(["fetch"]);
const INLINE_OFFLOAD_TOOLS = new Set([
  "memory_ledger_get",
  "get_current_time",
  "convert_time",
  "get_time_ago",
]);
const STATEFUL_EXTRA = new Set([
  "todo_list",
  "todo_add",
  "todo_set_status",
  "todo_remove",
  "memory_todo_list",
  "memory_todo_mutate",
  "memory_checkpoint_list",
  "memory_checkpoint_get",
  "delegation_get",
  "delegation_request_tab",
  "delegation_submit_result",
  ...PATH_TOOLS,
  ...URL_TOOLS,
]);

const MCP_BOOTSTRAP = [
  ...bbDigestCatalogToolNames(),
];

let registry: ToolRegistry | null = null;
let runtime: EcanRuntime | null = null;
let catalogToolNames: string[] = [...MCP_BOOTSTRAP];

export function bbClassifyOffload(
  toolName: string,
): "inline" | "opaque" | "stateful" {
  const base = stripServerPrefix(toolName);
  if (INLINE_OFFLOAD_TOOLS.has(base)) return "inline";
  if (STATEFUL_EXTRA.has(base)) return "stateful";
  return defaultToolSurfaceAdapter.classifyOffload(toolName);
}

function projectAuditArgsForBb(
  toolName: string,
  args: Record<string, unknown>,
): { mcpToolName: string; arguments: Record<string, unknown> } | null {
  const base = stripServerPrefix(toolName);
  if (PATH_TOOLS.has(base)) {
    const pathArg =
      typeof args.path === "string"
        ? args.path
        : typeof args.file_path === "string"
          ? args.file_path
          : undefined;
    return {
      mcpToolName: "read_file",
      arguments: pathArg != null ? { path: pathArg } : {},
    };
  }
  if (URL_TOOLS.has(base) || base === "fetch") {
    const url = typeof args.url === "string" ? args.url : undefined;
    return {
      mcpToolName: "fetch",
      arguments: url != null ? { url } : {},
    };
  }
  return null;
}

function buildRegisteredTool(name: string): RegisteredTool {
  const base = stripServerPrefix(name);
  ensureDigestModuleForTool(base);
  const digestMod = BB_TOOL_DIGEST_MODULES[base];
  const digestAdapters = digestMod ? asRegistryDigest(digestMod) : undefined;
  return {
    name: base,
    classifyOffload: bbClassifyOffload(base),
    ...(digestAdapters
      ? {
          buildDigest: (body: Record<string, unknown>) =>
            digestAdapters.buildDigest(body),
          digestSummary: (digest) => digestAdapters.digestSummary(digest),
        }
      : {}),
    projectAuditArgs: (toolName, args) =>
      projectAuditArgsForBb(toolName, args),
    // Execution stays in MCP chat loop; invoke is required for registerTool
    // when present — host calls invokeRegisteredTool only for in-process
    // tools. MCP tools still need digest handlers; invoke throws if used.
    invoke: async () => {
      throw new Error(
        `bb_tool_invoke_via_mcp_loop:${base} — use MCP chat tool loop`,
      );
    },
  };
}

function rebuildRegistry(toolNames: string[]): ToolRegistry {
  registry = createToolRegistry();
  const unique = [...new Set(toolNames.map((n) => stripServerPrefix(n)))];
  for (const name of unique) {
    if (!name) continue;
    registerTool(registry, buildRegisteredTool(name));
  }
  return registry;
}

function ensureRegistry(): ToolRegistry {
  if (registry) return registry;
  return rebuildRegistry(catalogToolNames);
}

/** Merge MCP / OpenAI tool names into the ECAN registry (digests first). */
export function registerMcpToolsWithBbEcan(
  toolNames: string[],
): ToolRegistry {
  const bases = toolNames.map((n) => stripServerPrefix(n)).filter(Boolean);
  for (const name of bases) ensureDigestModuleForTool(name);
  catalogToolNames = [...new Set([...catalogToolNames, ...bases])];
  return rebuildRegistry(catalogToolNames);
}

export function getBbToolRegistry(): ToolRegistry {
  return ensureRegistry();
}

export function getBbEcanRuntime(env: Env): EcanRuntime {
  const reg = getBbToolRegistry();
  const assurance = ecanAssurancePolicy(env);
  runtime = createEcanRuntime({
    assurance,
    registry: reg,
    tools: {
      recallToolName: "memory_ledger_get",
      classifyOffload: bbClassifyOffload,
      argAuditFamily(toolName: string) {
        const base = stripServerPrefix(toolName);
        if (PATH_TOOLS.has(base)) return "filesystem";
        if (URL_TOOLS.has(base) || base === "fetch") return "fetch";
        if (
          /^(?:read_query|write_query|list_tables|describe_table)$/i.test(base)
        ) {
          return "sql";
        }
        return defaultToolSurfaceAdapter.argAuditFamily?.(toolName) ?? null;
      },
    },
  });
  return runtime;
}

export function getBbToolSurfaceAdapter(env: Env): ToolSurfaceAdapter {
  return getBbEcanRuntime(env).tools;
}

export const bbToolSurfaceAdapter: ToolSurfaceAdapter = {
  get recallToolName() {
    return "memory_ledger_get";
  },
  classifyOffload: bbClassifyOffload,
  buildDigest(toolName, fullText) {
    return buildDigestForTool(getBbToolRegistry(), toolName, fullText);
  },
  argAuditFamily(toolName: string) {
    const base = stripServerPrefix(toolName);
    if (PATH_TOOLS.has(base)) return "filesystem";
    if (URL_TOOLS.has(base)) return "fetch";
    return defaultToolSurfaceAdapter.argAuditFamily?.(toolName) ?? null;
  },
};

// Eager digest/audit registration
ensureRegistry();
