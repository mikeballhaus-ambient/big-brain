import type { FastifyInstance } from "fastify";
import {
  CreateMcpServerRequestSchema,
  McpImportRequestSchema,
  PatchMcpServerRequestSchema,
  parseCursorMcpServersJson,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import {
  createMcpServer,
  deleteMcpServer,
  ensureDefaultMcpServers,
  getMcpServerById,
  listMcpServers,
  patchMcpServer,
} from "../mcp/mcp-store.js";
import { mcpRuntimePool } from "../mcp/mcp-runtime-pool.js";
import { probeMcpServer } from "../mcp/probe-mcp-server.js";
import { validateMcpHttpUrl } from "../mcp/validate-mcp-url.js";

async function assertHttpUrlAllowed(
  transport: string,
  url: string | undefined,
  env: Env,
): Promise<void> {
  if (transport !== "http") return;
  const raw = url?.trim();
  if (!raw) throw new Error("url is required for http transport");
  await validateMcpHttpUrl(raw, env);
}

export async function registerMcpServerRoutes(
  app: FastifyInstance,
  env: Env,
) {
  app.get("/api/v1/mcp/servers", async () => ({
    servers: listMcpServers(env),
  }));

  app.post("/api/v1/mcp/servers/ensure-defaults", async () => ({
    added: ensureDefaultMcpServers(env),
  }));

  app.post("/api/v1/mcp/servers/import", async (request, reply) => {
    const parsed = McpImportRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "Invalid import body",
        details: parsed.error.flatten(),
      });
    }
    const { entries, errors } = parseCursorMcpServersJson(parsed.data.json);
    const created = [];
    const skipped = errors.map((reason) => ({ key: "(parse)", reason }));

    for (const entry of entries) {
      try {
        await assertHttpUrlAllowed(
          entry.request.transport,
          entry.request.url,
          env,
        );
        created.push(createMcpServer(env, entry.request));
      } catch (err) {
        skipped.push({
          key: entry.key,
          reason: err instanceof Error ? err.message : "Import failed",
        });
      }
    }

    return reply.status(201).send({ created, skipped });
  });

  app.post("/api/v1/mcp/servers", async (request, reply) => {
    const parsed = CreateMcpServerRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "Invalid MCP server",
        details: parsed.error.flatten(),
      });
    }
    try {
      await assertHttpUrlAllowed(
        parsed.data.transport,
        parsed.data.url,
        env,
      );
    } catch (err) {
      return reply.status(400).send({
        error: err instanceof Error ? err.message : "Invalid URL",
      });
    }
    const server = createMcpServer(env, parsed.data);
    return reply.status(201).send(server);
  });

  app.patch<{ Params: { id: string } }>(
    "/api/v1/mcp/servers/:id",
    async (request, reply) => {
      const parsed = PatchMcpServerRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid patch",
          details: parsed.error.flatten(),
        });
      }
      const existing = getMcpServerById(env, request.params.id);
      if (!existing) {
        return reply.status(404).send({ error: "MCP server not found" });
      }
      const transport = parsed.data.transport ?? existing.transport;
      const url = parsed.data.url !== undefined ? parsed.data.url : existing.url;
      try {
        await assertHttpUrlAllowed(transport, url, env);
      } catch (err) {
        return reply.status(400).send({
          error: err instanceof Error ? err.message : "Invalid URL",
        });
      }
      try {
        const updated = patchMcpServer(env, request.params.id, parsed.data);
        if (!updated) {
          return reply.status(404).send({ error: "MCP server not found" });
        }
        await mcpRuntimePool.evict(updated.id);
        return updated;
      } catch (err) {
        return reply.status(400).send({
          error: err instanceof Error ? err.message : "Invalid patch",
        });
      }
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/v1/mcp/servers/:id",
    async (request, reply) => {
      const removed = deleteMcpServer(env, request.params.id);
      if (!removed) {
        return reply.status(404).send({ error: "MCP server not found" });
      }
      await mcpRuntimePool.evict(request.params.id);
      return reply.status(204).send();
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/v1/mcp/servers/:id/test",
    async (request, reply) => {
      const server = getMcpServerById(env, request.params.id);
      if (!server) {
        return reply.status(404).send({ error: "MCP server not found" });
      }
      const result = await probeMcpServer(server, env);
      if (!result.ok) {
        request.log.warn({ serverId: server.id, result }, "MCP probe failed");
      }
      return result;
    },
  );
}