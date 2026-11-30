import type { ChatSessionRecord } from "@/db/chat-db";
import {
  COMPANION_GLOBAL_BASE_PROMPT,
  STANDARD_VOICE_DESCRIPTION,
  buildVoiceSystemPrompt,
} from "@big-brain/shared";

/**
 * One JSONL line per session — TRL `messages` shape.
 * System prompt is the companion default (no RAG block); curate or merge with voice-seed for grounded rows.
 */
export function sessionsToSftJsonl(sessions: ChatSessionRecord[]): string {
  const lines = sessions
    .filter((s) => s.messages.some((m) => m.role === "user" && m.content.trim()))
    .map((s) => {
      const turns = s.messages
        .filter((m) => m.role === "user" || m.role === "assistant")
        .filter((m) => m.content.trim())
        .map((m) => ({ role: m.role, content: m.content }));
      if (turns.length === 0) return null;
      return JSON.stringify({
        sessionId: s.id,
        title: s.title,
        exportedAt: new Date().toISOString(),
        messages: [
          {
            role: "system",
            content: buildVoiceSystemPrompt(
              COMPANION_GLOBAL_BASE_PROMPT,
              STANDARD_VOICE_DESCRIPTION,
            ),
          },
          ...turns,
        ],
      });
    })
    .filter((line): line is string => line !== null);
  return `${lines.join("\n")}\n`;
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}