import Dexie, { type EntityTable } from "dexie";

export type StoredChatMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt: number;
};

export type ChatSessionRecord = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: StoredChatMessage[];
  /** Subset of agent-attached datasets for RAG in this tab; omit = all attached. */
  enabledDatasetIds?: string[];
  /** When false, chat sends with `useRag: false` for this tab. */
  ragEnabled?: boolean;
  /** Subset of globally enabled MCP servers for this tab; omit = all enabled. */
  enabledMcpServerIds?: string[];
  /** When false, chat sends with `useTools: false` for this tab. */
  mcpToolsEnabled?: boolean;
};

class ChatDatabase extends Dexie {
  sessions!: EntityTable<ChatSessionRecord, "id">;

  constructor() {
    super("BigBrainChat");
    this.version(1).stores({
      sessions: "id, updatedAt",
    });
    // v2: optional enabledMcpServerIds / mcpToolsEnabled on session records (no index change).
    this.version(2).stores({
      sessions: "id, updatedAt",
    });
  }
}

export const chatDb = new ChatDatabase();