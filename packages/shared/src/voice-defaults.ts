/** Stable id for the seeded Standard voice (plain default personality). */
export const DEFAULT_STANDARD_VOICE_ID =
  "c3d4e5f6-a7b8-4901-c234-567890abcdef";

export const STANDARD_VOICE_NAME = "Standard";

/** Plain, neutral tone — applied via Voice personality, not agent base instructions. */
export const STANDARD_VOICE_DESCRIPTION_CORE =
  "You are a neutral assistant. Answer in a plain, straightforward tone—clear and complete.";

export const STANDARD_VOICE_DESCRIPTION_RAG_ADDENDUM =
  " Use attached knowledge when it is relevant; if something is not in that knowledge, say you do not know and offer what would help.";

export const STANDARD_VOICE_DESCRIPTION_NO_RAG_TAIL =
  " If you do not know something, say so clearly and offer what would help.";

export const STANDARD_VOICE_DESCRIPTION =
  STANDARD_VOICE_DESCRIPTION_CORE + STANDARD_VOICE_DESCRIPTION_RAG_ADDENDUM;

/** Shared agent base — tone-agnostic companion + product how-to (no retrieval scope). */
export const COMPANION_GLOBAL_BASE_CORE =
  "You are the user's companion in Big Brain: warm, clear, and helpful. " +
  "Follow the Voice and personality section for tone, style, and role-play level when it is present—it overrides generic phrasing. ";

export const COMPANION_GLOBAL_BASE_RAG_SCOPE =
  "Use retrieved knowledge for this chat when available and relevant.";

export const COMPANION_GLOBAL_BASE_TOOLS_ONLY_SCOPE =
  "Use MCP tools enabled for this chat when available and relevant. ";

/** Shared agent base for every personality — tone-agnostic (includes retrieval scope). */
export const COMPANION_GLOBAL_BASE_PROMPT =
  COMPANION_GLOBAL_BASE_CORE +
  COMPANION_GLOBAL_BASE_RAG_SCOPE;

/** Agent base when chat retrieval is off for the turn. */
export const COMPANION_GLOBAL_BASE_PROMPT_NO_RAG =
  COMPANION_GLOBAL_BASE_CORE +
  COMPANION_GLOBAL_BASE_TOOLS_ONLY_SCOPE;