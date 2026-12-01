#!/usr/bin/env node
/**
 * ECAN session todo MCP — list/add/update only (lighter than neural-memory).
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
    name: "todo_list",
    description: "List task items for this chat tab.",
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
    description: "Add one or more task items for this chat tab.",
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
    description: "Update todo status (e.g. in_progress, done).",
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
];

const server = new Server(
  { name: "big-brain-todo", version: "0.1.0" },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  try {
    let data;
    const sid = encodeURIComponent(args.sessionId);
    switch (name) {
      case "todo_list": {
        data = await apiFetch(`/api/v1/sessions/${sid}/todos`);
        break;
      }
      case "todo_add": {
        data = await apiFetch(`/api/v1/ecan/sessions/${sid}/todos`, {
          method: "PATCH",
          body: JSON.stringify({
            add: args.items,
            provenance: "tool",
          }),
        });
        break;
      }
      case "todo_set_status": {
        data = await apiFetch(`/api/v1/ecan/sessions/${sid}/todos`, {
          method: "PATCH",
          body: JSON.stringify({
            updates: args.updates,
            provenance: "tool",
          }),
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