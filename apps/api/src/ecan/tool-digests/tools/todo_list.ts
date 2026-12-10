import type { ToolResultDigest } from "@big-brain/shared";
import { asBoolOk } from "../shared.js";
import type { BbToolDigestModule } from "../types.js";

export type TodoListDigest = ToolResultDigest & { ok: boolean };

function mapStatus(status: unknown): string {
  const s = typeof status === "string" ? status : "pending";
  return s;
}

function todosFromBody(
  body: Record<string, unknown>,
): { id: string; title: string; status: string }[] {
  const todos: { id: string; title: string; status: string }[] = [];
  const raw = Array.isArray(body.todos) ? body.todos : [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id : "";
    if (!id) continue;
    const title =
      typeof row.title === "string" && row.title.trim()
        ? row.title.trim()
        : typeof row.content === "string" && row.content.trim()
          ? row.content.trim()
          : id;
    todos.push({ id, title, status: mapStatus(row.status) });
  }
  return todos;
}

export function createTodoListDigest(
  toolName: string,
): BbToolDigestModule<TodoListDigest> {
  return {
    toolName,
    buildDigest(body) {
      const todos = todosFromBody(body);
      const digest: TodoListDigest = { ok: asBoolOk(body) };
      if (todos.length) digest.todos = todos;
      else digest.note = `${toolName} list empty or unread`;
      return digest;
    },
    summarizeDigest(d) {
      if (!d.todos?.length) return `${toolName} todos=0`;
      const bits = d.todos
        .map((t) => `[${t.status}] ${t.title} (id=${t.id})`)
        .join("; ");
      return `${toolName} todos=${d.todos.length} ${bits}`;
    },
  };
}

export const todoListDigest = createTodoListDigest("todo_list");
export const todoAddDigest = createTodoListDigest("todo_add");
export const todoSetStatusDigest = createTodoListDigest("todo_set_status");
export const todoRemoveDigest = createTodoListDigest("todo_remove");
export const memoryTodoListDigest = createTodoListDigest("memory_todo_list");
export const memoryTodoMutateDigest = createTodoListDigest("memory_todo_mutate");
