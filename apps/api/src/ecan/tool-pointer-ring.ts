import type { OwmLedgerToolPointerHint } from "@big-brain/shared";
import { createToolPointerRing } from "@ecan-framework/node";

/** Process-scoped write-through of render/ledger digests (lifetime, no sliding drop). */
const ring = createToolPointerRing();

export function recordBbToolPointer(
  sessionKey: string,
  hint: OwmLedgerToolPointerHint,
): void {
  ring.record(sessionKey, hint);
}

export function listBbToolPointers(
  sessionKey: string,
): OwmLedgerToolPointerHint[] {
  return ring.list(sessionKey);
}

export function clearBbToolPointers(sessionKey: string): void {
  ring.clear(sessionKey);
}
