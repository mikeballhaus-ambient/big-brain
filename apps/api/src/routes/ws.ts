import type { FastifyInstance } from "fastify";
import { registerWsClient, broadcast } from "../ws/hub.js";

export async function registerWsRoutes(app: FastifyInstance) {
  app.get("/api/v1/ws", { websocket: true }, (socket) => {
    registerWsClient(socket);
    broadcast("system", "system.ws.connected", { ok: true });
    socket.on("message", (raw: Buffer | string) => {
      try {
        const text = typeof raw === "string" ? raw : raw.toString("utf8");
        const msg = JSON.parse(text) as { type?: string };
        if (msg.type === "ping") {
          socket.send(JSON.stringify({ type: "pong", ts: new Date().toISOString() }));
        }
      } catch {
        /* ignore */
      }
    });
  });
}