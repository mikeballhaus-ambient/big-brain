import { randomUUID } from "node:crypto";
import type { OperationStatus } from "@big-brain/shared";

const ops = new Map<string, OperationStatus>();

export function createOperation(kind: string): OperationStatus {
  const now = new Date().toISOString();
  const op: OperationStatus = {
    id: randomUUID(),
    kind,
    status: "accepted",
    createdAt: now,
    updatedAt: now,
  };
  ops.set(op.id, op);
  return op;
}

export function updateOperation(
  id: string,
  patch: Partial<Pick<OperationStatus, "status" | "message">>,
): OperationStatus | undefined {
  const cur = ops.get(id);
  if (!cur) return undefined;
  const next: OperationStatus = {
    ...cur,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  ops.set(id, next);
  return next;
}

export function getOperation(id: string): OperationStatus | undefined {
  return ops.get(id);
}