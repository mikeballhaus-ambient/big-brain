import type { Capabilities } from "@big-brain/shared";

export async function fetchCapabilities(): Promise<Capabilities> {
  const res = await fetch("/api/v1/capabilities");
  if (!res.ok) throw new Error(`capabilities ${res.status}`);
  return res.json() as Promise<Capabilities>;
}