#!/usr/bin/env node
/**
 * Serves fixtures/knowledge/http for local URL acquire tests.
 *   npm run fixtures:http
 *
 * Use catalog urlSource.devHttpUrl with dev API allowlist (npm run dev).
 */
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "fixtures",
  "knowledge",
  "http",
);
const port = Number(process.env.FIXTURE_HTTP_PORT ?? 9080);
const host = process.env.FIXTURE_HTTP_HOST ?? "127.0.0.1";

const mime = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url ?? "/", `http://${host}`).pathname);
  const safe = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, "");
  const filePath = path.join(root, safe === "/" ? "big-brain-fixture-article.html" : safe);
  if (!filePath.startsWith(root) || !existsSync(filePath)) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const body = readFileSync(filePath);
  res.writeHead(200, {
    "Content-Type": mime[ext] ?? "application/octet-stream",
    "Content-Length": body.length,
  });
  res.end(body);
});

server.listen(port, host, () => {
  console.log(`Fixture HTTP server at http://${host}:${port}/`);
  console.log(`  Article: http://${host}:${port}/big-brain-fixture-article.html`);
  console.log("Pair with npm run dev (API allowlists 127.0.0.1 for URL fetch).");
});