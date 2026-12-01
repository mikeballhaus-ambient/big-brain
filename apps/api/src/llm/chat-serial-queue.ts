/**
 * One in-flight vLLM chat completion at a time (single llm-chat connection).
 */
let chain: Promise<void> = Promise.resolve();

export async function withLlmChatSlot<T>(work: () => Promise<T>): Promise<T> {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const prev = chain;
  chain = prev.then(() => gate);
  await prev;
  try {
    return await work();
  } finally {
    release();
  }
}