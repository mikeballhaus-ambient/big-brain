/** Max assistant↔tool rounds per user message. */
export const MCP_MAX_TOOL_ROUNDS = 5;

/** Per MCP tools/call timeout. */
export const MCP_TOOL_CALL_TIMEOUT_MS = 30_000;

/** Truncate tool output injected into the LLM context. */
export const MCP_MAX_TOOL_RESULT_CHARS = 12_000;

/** Connect timeout when opening stdio servers for chat. */
export const MCP_CHAT_CONNECT_TIMEOUT_MS = 25_000;

/** Cap tool schema description length sent to the chat LLM (many MCPs × long text → context overflow). */
export const MCP_TOOL_DESCRIPTION_MAX_CHARS = 240;