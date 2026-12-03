# Chat session persistence (browser)

IndexedDB (`BigBrainChat` / `ChatSessionRecord.messages`) is the **source of truth** for chat thread text after reload. In-memory `messages` in `ChatView` is authoritative while the tab is open; Dexie must never be worse than what the user already saw.

## Write path

| Step | Behavior |
|------|-----------|
| User bubble | Persisted immediately (`buildPersistableMessages` includes all user rows). |
| Assistant during stream | **Not** persisted until there is content, `planeManifest`, and/or tool activity. Empty `streaming` stubs are never written. |
| Assistant on `done` | Full row (content, manifest, tools); `pendingReply` cleared implicitly (not stored). |
| Debounced persist | Same filter as above — prevents a late stub flush from clobbering a finished turn. |
| `saveSessionMessages` | Serialized queue (`enqueueSessionWrite`); merges with existing (`mergeStoredMessageLists` + `pickRicherAssistant`); then `pruneHollowAssistantShells`; **`JSON` clone** before `update` so Vue proxies never hit IndexedDB (`DataCloneError`). |
| Scope settings | `chatDb.sessions.update` **only** RAG/MCP fields — never replaces `messages`. |

## Read path

| Step | Behavior |
|------|-----------|
| `loadMessages` | `getSession` → prune hollow assistants → optional heal write if legacy junk → map to `UiMessage`. |
| Interrupted | `pendingReply === true` with partial tools but no final content/manifest. |
| Storage incomplete | Legacy empty assistant shell without `pendingReply` (should disappear after prune/heal). |
| Keep-alive | Chat route cached in `KeepAlive`; hard refresh always hits Dexie. |
| Active SSE | `activeChatStreams` + generation guard; reconnect UI via `mergeActiveStreamIntoUi`. |

## Failure modes (mitigated)

1. **Stale full-record scope put** — scope updates are partial patches only.
2. **Concurrent persist** — single write chain; merge keeps richer assistant per id.
3. **Empty stub after refresh** — stubs no longer persisted; merge penalizes `pendingReply` shells.
4. **Navigation mid-turn** — keep-alive + `waitForChatInflight` on unmount flush; partial tool rows still persist.

## Implementation map

- `apps/web/src/lib/chat-message-persist.ts` — build + prune
- `apps/web/src/db/merge-stored-messages.ts` — merge-by-id wealth
- `apps/web/src/composables/useChatSessionStore.ts` — Dexie queue
- `apps/web/src/views/ChatView.vue` — load / send / SSE