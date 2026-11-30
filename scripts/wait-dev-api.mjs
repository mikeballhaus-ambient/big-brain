#!/usr/bin/env node
import { fileURLToPath } from "node:url";

const DEFAULT_PORT = "4101";
const POLL_MS = 400;
const TIMEOUT_MS = 120_000;

/**
 * Block until the dev API responds on /api/v1/health (avoids Vite proxy ECONNREFUSED on boot).
 */
export async function waitForDevApi(options = {}) {
  const port = String(options.port ?? process.env.PORT ?? DEFAULT_PORT);
  const url = `http://127.0.0.1:${port}/api/v1/health`;
  const deadline = Date.now() + (options.timeoutMs ?? TIMEOUT_MS);
  let loggedWait = false;

  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        console.log(`[dev] API ready (${url})`);
        return;
      }
    } catch {
      /* not up yet */
    }
    if (!loggedWait) {
      console.log(`[dev] Waiting for API on :${port} before starting Vite…`);
      loggedWait = true;
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }

  console.error(`[dev] Timed out waiting for API at ${url}`);
  console.error("      Check the [api] process in this terminal for build or crash errors.");
  process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await waitForDevApi();
}