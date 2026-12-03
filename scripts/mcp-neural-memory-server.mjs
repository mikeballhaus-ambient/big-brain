#!/usr/bin/env node
/**
 * ECAN P3 neural-memory MCP — thin facade over host `/api/v1/ecan/sessions/...`.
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

const TOOLS = [
  {
    name: "memory_checkpoint_list",
    description:
      "List stored turn summaries for this chat session (newest last).",
    inputSchema: {
      type: "object",
      properties: {
        sessionId: { type: "string", format: "uuid" },
        limit: { type: "number" },
      },
      required: ["sessionId"],
    },
  },
  {
    name: "memory_checkpoint_get",
    description:
      "Get one stored turn summary by turn number (0 = first turn).",
    inputSchema: {
      type: "object",
      properties: {
        sessionId: { type: "string", format: "uuid" },
        turnIndex: { type: "integer", minimum: 0 },
      },
      required: ["sessionId", "turnIndex"],
    },
  },
  {
    name: "memory_todo_list",
    description: "List task items for this chat session.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId: { type: "string", format: "uuid" },
      },
      required: ["sessionId"],
    },
  },
  {
    name: "memory_todo_mutate",
    description:
      "Add todos or update status (pending, in_progress, done, cancelled). Use cancelled to dismiss items from the open list; list ids with memory_todo_list first.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId: { type: "string", format: "uuid" },
        add: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              detail: { type: "string" },
            },
            required: ["title"],
          },
        },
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
        },
      },
      required: ["sessionId"],
    },
  },
  {
    name: "memory_ledger_get",
    description:
      "Fetch one OWM ledger row by id (e.g. tool_execution from a pointer). Session-scoped.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId: { type: "string", format: "uuid" },
        eventId: { type: "string", format: "uuid" },
      },
      required: ["sessionId", "eventId"],
    },
  },
  {
    name: "memory_ledger_append",
    description:
      "Append a short session note (tool_result, user_edit, or clarification).",
    inputSchema: {
      type: "object",
      properties: {
        sessionId: { type: "string", format: "uuid" },
        eventType: {
          type: "string",
          enum: ["tool_result", "user_edit", "clarification"],
        },
        payload: { type: "object" },
        turnIndex: { type: "integer", minimum: 0 },
      },
      required: ["sessionId", "eventType"],
    },
  },
];

const server = new Server(
  { name: "big-brain-neural-memory", version: "0.1.0" },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  try {
    let data;
    switch (name) {
      case "memory_checkpoint_list": {
        data = await apiFetch(
          `/api/v1/ecan/sessions/${encodeURIComponent(args.sessionId)}/checkpoints`,
        );
        break;
      }
      case "memory_checkpoint_get": {
        data = await apiFetch(
          `/api/v1/ecan/sessions/${encodeURIComponent(args.sessionId)}/turns/${args.turnIndex}/trace`,
        );
        data = data.checkpoint;
        break;
      }
      case "memory_todo_list": {
        data = await apiFetch(
          `/api/v1/sessions/${encodeURIComponent(args.sessionId)}/todos`,
        );
        break;
      }
      case "memory_todo_mutate": {
        data = await apiFetch(
          `/api/v1/sessions/${encodeURIComponent(args.sessionId)}/todos`,
          {
            method: "PATCH",
            body: JSON.stringify({
              add: args.add,
              updates: args.updates,
              provenance: "tool",
            }),
          },
        );
        break;
      }
      case "memory_ledger_get": {
        data = await apiFetch(
          `/api/v1/ecan/sessions/${encodeURIComponent(args.sessionId)}/ledger/${encodeURIComponent(args.eventId)}`,
        );
        break;
      }
      case "memory_ledger_append": {
        data = await apiFetch(
          `/api/v1/ecan/sessions/${encodeURIComponent(args.sessionId)}/ledger`,
          {
            method: "POST",
            body: JSON.stringify({
              eventType: args.eventType,
              payload: args.payload,
              turnIndex: args.turnIndex,
            }),
          },
        );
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