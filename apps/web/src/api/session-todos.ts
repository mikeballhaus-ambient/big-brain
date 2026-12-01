import type { OwmTodo } from "@big-brain/shared";

export type SessionTodosResponse = {
  sessionId: string;
  todos: OwmTodo[];
};

export async function fetchSessionTodos(
  sessionId: string,
): Promise<SessionTodosResponse> {
  const res = await fetch(
    `/api/v1/sessions/${encodeURIComponent(sessionId)}/todos`,
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`session todos ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<SessionTodosResponse>;
}