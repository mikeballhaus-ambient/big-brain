export function isLlmContextLengthError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    /maximum context length/i.test(msg) ||
    /input tokens/i.test(msg) ||
    /context length is \d+/i.test(msg)
  );
}

export function formatLlmContextLengthHint(maxChars = 600): string {
  return (
    "The chat request exceeded this model's context window (often with all MCP tools + RAG + long system prompt). " +
    "Try: disable unused MCP servers for this tab, turn off retrieval for a tools-only turn, shorten thread history, or raise " +
    "BB_VLLM_MAX_MODEL_LEN if your GPU allows."
  ).slice(0, maxChars);
}