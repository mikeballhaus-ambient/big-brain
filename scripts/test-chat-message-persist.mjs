/**
 * Quick oracle for chat IndexedDB persist rules (no Dexie).
 * Run: node --import tsx scripts/test-chat-message-persist.mjs
 */
import assert from "node:assert/strict";
import {
  buildPersistableMessages,
  pruneHollowAssistantShells,
} from "../apps/web/src/lib/chat-message-persist.ts";
import { mergeStoredMessageLists } from "../apps/web/src/db/merge-stored-messages.ts";

const user = {
  id: "u1",
  role: "user",
  content: "hello",
  createdAt: 1,
};
const richAsst = {
  id: "a1",
  role: "assistant",
  content: "done",
  createdAt: 2,
  planeManifest: { version: 1 },
};
const hollowAsst = {
  id: "a1",
  role: "assistant",
  content: "",
  createdAt: 2,
};

assert.deepEqual(
  buildPersistableMessages([
    user,
    { id: "a2", role: "assistant", content: "", streaming: true },
  ]).map((m) => m.id),
  ["u1"],
);

assert.deepEqual(
  mergeStoredMessageLists([user, richAsst], [user, hollowAsst])[1].content,
  "done",
);

assert.deepEqual(
  pruneHollowAssistantShells([user, hollowAsst]).length,
  1,
);

console.log("test-chat-message-persist: ok");