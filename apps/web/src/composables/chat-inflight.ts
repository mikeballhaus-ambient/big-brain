/** In-flight `send()` per chat session so unmount can await completion before persisting. */
const inflightBySession = new Map<string, Promise<void>>();

export function trackChatInflight(
  sessionId: string,
  promise: Promise<void>,
): void {
  const tracked = promise.finally(() => {
    if (inflightBySession.get(sessionId) === tracked) {
      inflightBySession.delete(sessionId);
    }
  });
  inflightBySession.set(sessionId, tracked);
}

export function waitForChatInflight(sessionId: string): Promise<void> {
  return inflightBySession.get(sessionId) ?? Promise.resolve();
}