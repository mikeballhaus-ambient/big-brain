#!/usr/bin/env node
/**
 * Mock RSS / Atom feeds for feed acquire tests.
 *   npm run fixtures:feed
 *
 *   http://127.0.0.1:9082/ag-updates.rss.xml
 *   http://127.0.0.1:9082/ag-updates.atom.xml
 */
import http from "node:http";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "fixtures",
  "knowledge",
  "feed",
);
const port = Number(process.env.FIXTURE_FEED_PORT ?? 9082);
const host = process.env.FIXTURE_FEED_HOST ?? "127.0.0.1";

const mime = {
  ".xml": "application/rss+xml; charset=utf-8",
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url ?? "/", `http://${host}`).pathname);
  const safe = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, "");
  const rel = safe === "/" ? "/ag-updates.rss.xml" : safe;
  const filePath = path.join(root, rel.replace(/^\//, ""));
  if (!filePath.startsWith(root) || !existsSync(filePath)) {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
    return;
  }
  const body = readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const type =
    filePath.includes("atom") ? "application/atom+xml; charset=utf-8" : mime[ext] ?? "application/xml";
  res.writeHead(200, {
    "Content-Type": type,
    "Content-Length": body.length,
  });
  res.end(body);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`Port ${port} is already in use — another fixtures:feed is probably running.`);
    console.error(`  Try: curl -s http://${host}:${port}/ag-updates.rss.xml | head`);
    console.error(`  Or stop it: fuser -k ${port}/tcp`);
    process.exit(1);
  }
  throw err;
});

server.listen(port, host, () => {
  console.log(`Fixture feeds at http://${host}:${port}/`);
  console.log(`  RSS:  http://${host}:${port}/ag-updates.rss.xml`);
  console.log(`  Atom: http://${host}:${port}/ag-updates.atom.xml`);
  console.log("Pair with npm run dev (API allowlists 127.0.0.1 for HTTP fetch).");
});