import { randomUUID } from "node:crypto";
import type { WebSocket } from "ws";
import type { WsEvent } from "@big-brain/shared";

type WsChannel = WsEvent["channel"];

const clients = new Set<WebSocket>();

export function registerWsClient(socket: WebSocket): void {
  clients.add(socket);
  socket.on("close", () => clients.delete(socket));
}

export function broadcast(
  channel: WsChannel,
  type: string,
  payload: Record<string, unknown> = {},
  operationId?: string,
): WsEvent {
  const event: WsEvent = {
    id: randomUUID(),
    operationId,
    channel,
    type,
    ts: new Date().toISOString(),
    payload,
  };
  const data = JSON.stringify(event);
  for (const client of clients) {
    if (client.readyState === 1) {
      client.send(data);
    }
  }
  return event;
}