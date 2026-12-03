import Dexie, { type EntityTable } from "dexie";
import type {
  ChatToolActivityItem,
  NcpBenchArm,
  PlaneManifest,
} from "@big-brain/shared";

export type StoredChatMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt: number;
  planeManifest?: PlaneManifest;
  toolActivity?: ChatToolActivityItem[];
  /** Parsed turn-memory block (UI toggle); mirrored from `owmCommit` when present. */
  episodicSnapshotText?: string;
  episodicInBand?: boolean;
  /** Saved while a stream was in flight; cleared on `done`. */
  pendingReply?: boolean;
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
  /** NCP benchmark arm for this tab when lab benchmark mode is on. */
  ncpBenchArm?: NcpBenchArm;
  delegationMeta?: {
    delegationId: string;
    parentSessionId: string;
    taskBrief?: string;
    scopesLocked?: boolean;
  };
  /** Chat requests rejected before SSE (P4 / program / HA catalog). */
  ecanPreTurnAuditFailures?: number;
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
    this.version(3).stores({
      sessions: "id, updatedAt",
    });
    this.version(4).stores({
      sessions: "id, updatedAt",
    });
  }
}

export const chatDb = new ChatDatabase();