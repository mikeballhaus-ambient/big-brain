#!/usr/bin/env node
/**
 * Session todo MCP — list, add, status updates, and cancel/remove from the open list.
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiPkg = path.resolve(here, "../apps/api/package.json");
const require = createRequire(apiPkg);

const { Server } = require("@modelcontextprotocol/sdk/server/index.js");
const { StdioServerTransport } = require(
  "@modelcontextprotocol/sdk/server/stdio.js",
);
const {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} = require("@modelcontextprotocol/sdk/types.js");

const API_BASE =
  process.env.BB_API_URL?.replace(/\/$/, "") ?? "http://127.0.0.1:4100";

async function apiFetch(pathname, init) {
  const res = await fetch(`${API_BASE}${pathname}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`${res.status} ${text.slice(0, 300)}`);
  }
  return text ? JSON.parse(text) : {};
}

const OPEN_STATUSES = new Set(["pending", "in_progress"]);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value) {
  return typeof value === "string" && UUID_RE.test(value.trim());
}

function filterValidUuids(ids) {
  return (ids ?? []).filter(isUuid);
}

const TOOLS = [
  {
    name: "todo_list",
    description:
      "List todos for this chat tab (all statuses). Requires sessionId.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId: { type: "string", format: "uuid" },
      },
      required: ["sessionId"],
    },
  },
  {
    name: "todo_add",
    description:
      "Add one or more task items. Use after todo_remove (cancelAllOpen) when replacing the whole open list.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId: { type: "string", format: "uuid" },
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              detail: { type: "string" },
            },
            required: ["title"],
          },
          minItems: 1,
        },
      },
      required: ["sessionId", "items"],
    },
  },
  {
    name: "todo_set_status",
    description:
      "Update status by id: pending, in_progress, done (completed), or cancelled (dismissed from open list). Prefer todo_remove to cancel multiple items.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId: { type: "string", format: "uuid" },
        updates: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string", format: "uuid" },
              status: {
                type: "string",
                enum: ["pending", "in_progress", "done", "cancelled"],
              },
            },
            required: ["id", "status"],
          },
          minItems: 1,
        },
      },
      required: ["sessionId", "updates"],
    },
  },
  {
    name: "todo_remove",
    description:
      "Cancel todos so they leave the open list (soft remove; status becomes cancelled). Pass ids and/or cancelAllOpen to clear every open item before a new plan.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId: { type: "string", format: "uuid" },
        ids: {
          type: "array",
          items: { type: "string", format: "uuid" },
          minItems: 1,
        },
        cancelAllOpen: {
          type: "boolean",
          description:
            "When true, cancel every pending and in_progress todo for this tab.",
        },
      },
      required: ["sessionId"],
    },
  },
];

function todosPatchPath(sessionId) {
  return `/api/v1/sessions/${encodeURIComponent(sessionId)}/todos`;
}

async function patchTodos(sessionId, body) {
  return apiFetch(todosPatchPath(sessionId), {
    method: "PATCH",
    body: JSON.stringify({ ...body, provenance: "tool" }),
  });
}

async function resolveRemoveIds(sessionId, ids, cancelAllOpen) {
  const idSet = new Set(filterValidUuids(ids));
  if (cancelAllOpen) {
    const listed = await apiFetch(todosPatchPath(sessionId));
    const open = (listed.todos ?? []).filter((t) => OPEN_STATUSES.has(t.status));
    for (const t of open) idSet.add(t.id);
  }
  return [...idSet];
}

const server = new Server(
  { name: "big-brain-todo", version: "0.1.0" },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  try {
    let data;
    switch (name) {
      case "todo_list": {
        data = await apiFetch(todosPatchPath(args.sessionId));
        break;
      }
      case "todo_add": {
        data = await patchTodos(args.sessionId, { add: args.items });
        break;
      }
      case "todo_set_status": {
        const updates = (args.updates ?? []).filter((u) => isUuid(u?.id));
        if (updates.length === 0) {
          throw new Error(
            "todo_set_status: no valid todo ids — run todo_list and pass exact UUID ids from digest.todos or the list result",
          );
        }
        data = await patchTodos(args.sessionId, { updates });
        const updated = new Set(data.updatedIds ?? []);
        const missed = updates.map((u) => u.id).filter((id) => !updated.has(id));
        if (missed.length > 0) {
          throw new Error(
            `todo_set_status: id(s) not updated: ${missed.join(", ")} — run todo_list and use exact UUIDs`,
          );
        }
        break;
      }
      case "todo_remove": {
        const rawIds = Array.isArray(args.ids) ? args.ids : [];
        const validIds = filterValidUuids(rawIds);
        const cancelAll = args.cancelAllOpen === true;
        if (!cancelAll && validIds.length === 0) {
          throw new Error(
            rawIds.length > 0
              ? "todo_remove: ids must be exact UUIDs — run todo_list (junk/truncated ids are rejected; do not invent cancelAllOpen)"
              : "todo_remove requires ids[] and/or cancelAllOpen: true",
          );
        }
        if (cancelAll && validIds.length === 0) {
          data = await patchTodos(args.sessionId, { cancelAllOpen: true });
          break;
        }
        const targetIds = await resolveRemoveIds(
          args.sessionId,
          validIds,
          cancelAll,
        );
        if (targetIds.length === 0) {
          data = await apiFetch(todosPatchPath(args.sessionId));
          break;
        }
        data = await patchTodos(args.sessionId, {
          updates: targetIds.map((id) => ({ id, status: "cancelled" })),
        });
        break;
      }
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
    return {
      content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      content: [{ type: "text", text: message }],
      isError: true,
    };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);