#!/usr/bin/env node
/**
 * Session delegation MCP — companion sub-tabs (ECAN assurance is bolt-on on the host).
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
  if (res.status === 202 || res.status === 403) {
    return text ? JSON.parse(text) : { status: res.status };
  }
  if (!res.ok) {
    throw new Error(`${res.status} ${text.slice(0, 300)}`);
  }
  return text ? JSON.parse(text) : {};
}

const TOOLS = [
  {
    name: "delegation_request_tab",
    description:
      "Request a new chat tab to work a sub-task (parent session). UI opens tab via WebSocket.",
    inputSchema: {
      type: "object",
      properties: {
        parentSessionId: { type: "string", format: "uuid" },
        title: { type: "string" },
        taskBrief: { type: "string" },
        childDatasetIds: {
          type: "array",
          items: { type: "string", format: "uuid" },
        },
        childMcpServerIds: {
          type: "array",
          items: { type: "string", format: "uuid" },
        },
        ragEnabled: { type: "boolean" },
        maxChildTurns: { type: "integer", minimum: 1, maximum: 10 },
        todoId: { type: "string", format: "uuid" },
        childProgramTemplateId: { type: "string" },
      },
      required: ["parentSessionId", "title", "taskBrief"],
    },
  },
  {
    name: "delegation_submit_result",
    description:
      "Child session reports task result back to the parent delegation record.",
    inputSchema: {
      type: "object",
      properties: {
        delegationId: { type: "string", format: "uuid" },
        childSessionId: { type: "string", format: "uuid" },
        resultSummary: { type: "string" },
        status: { type: "string", enum: ["completed", "failed"] },
      },
      required: ["delegationId", "childSessionId", "resultSummary"],
    },
  },
  {
    name: "delegation_get",
    description: "Fetch one delegation by id.",
    inputSchema: {
      type: "object",
      properties: {
        delegationId: { type: "string", format: "uuid" },
      },
      required: ["delegationId"],
    },
  },
];

const server = new Server(
  { name: "big-brain-delegation", version: "0.1.0" },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  try {
    let data;
    switch (name) {
      case "delegation_request_tab": {
        data = await apiFetch("/api/v1/sessions/delegations", {
          method: "POST",
          body: JSON.stringify({
            parentSessionId: args.parentSessionId,
            title: args.title,
            taskBrief: args.taskBrief,
            childDatasetIds: args.childDatasetIds,
            childMcpServerIds: args.childMcpServerIds,
            ragEnabled: args.ragEnabled,
            maxChildTurns: args.maxChildTurns,
            todoId: args.todoId,
            childProgramTemplateId: args.childProgramTemplateId,
          }),
        });
        break;
      }
      case "delegation_submit_result": {
        data = await apiFetch(
          `/api/v1/sessions/delegations/${encodeURIComponent(args.delegationId)}/complete`,
          {
            method: "POST",
            body: JSON.stringify({
              childSessionId: args.childSessionId,
              resultSummary: args.resultSummary,
              status: args.status,
            }),
          },
        );
        break;
      }
      case "delegation_get": {
        data = await apiFetch(
          `/api/v1/sessions/delegations/${encodeURIComponent(args.delegationId)}`,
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