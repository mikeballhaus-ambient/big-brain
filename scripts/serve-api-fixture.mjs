#!/usr/bin/env node
/**
 * Mock REST JSON API for Acquire API snapshot tests.
 *   npm run fixtures:api
 *
 *   GET http://127.0.0.1:9081/v1/crops
 *   GET http://127.0.0.1:9081/v1/crops?page=1&limit=2  (paginated)
 *
 * Auth (default on): set FIXTURE_API_TOKEN=off to disable, or a custom secret.
 *   Authorization: Bearer bb-fixture-dev-token
 */
import http from "node:http";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "fixtures",
  "knowledge",
  "api",
);
const port = Number(process.env.FIXTURE_API_PORT ?? 9081);
const host = process.env.FIXTURE_API_HOST ?? "127.0.0.1";
const fixtureToken =
  process.env.FIXTURE_API_TOKEN === "off"
    ? ""
    : (process.env.FIXTURE_API_TOKEN ?? "bb-fixture-dev-token").trim();

const crops = JSON.parse(readFileSync(path.join(root, "crops.json"), "utf8"));

function sendJson(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(json),
  });
  res.end(json);
}

function tokenFromAuthHeader(header) {
  const h = String(header).trim();
  if (/^bearer\s+/i.test(h)) return h.replace(/^bearer\s+/i, "").trim();
  return h;
}

function authorize(req, res) {
  if (!fixtureToken) return true;
  const header = req.headers.authorization ?? "";
  const normalized = tokenFromAuthHeader(header);
  const withPrefix = header.replace(/^authorization\s*:\s*/i, "").trim();
  const candidate = tokenFromAuthHeader(withPrefix);
  if (normalized === fixtureToken || candidate === fixtureToken || header === fixtureToken) {
    return true;
  }
  sendJson(res, 401, {
    error: "Unauthorized",
    hint: "Send Authorization: Bearer <FIXTURE_API_TOKEN>",
  });
  return false;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://${host}`);
  if (req.method !== "GET") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  if (url.pathname === "/v1/crops" || url.pathname === "/v1/crops/") {
    if (!authorize(req, res)) return;
    const page = Number(url.searchParams.get("page") ?? "1");
    const limit = Number(url.searchParams.get("limit") ?? String(crops.items.length));
    const items = crops.items.slice((page - 1) * limit, page * limit);
    const body = {
      title: crops.title,
      updated: crops.updated,
      marker: crops.marker,
      page,
      limit,
      items,
    };
    sendJson(res, 200, body);
    return;
  }

  sendJson(res, 404, { error: "Not found" });
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `Port ${port} is already in use — another fixtures:api is probably running.`,
    );
    console.error(`  Try: curl -s http://${host}:${port}/v1/crops`);
    console.error(`  Or stop it: fuser -k ${port}/tcp`);
    process.exit(1);
  }
  throw err;
});

server.listen(port, host, () => {
  console.log(`Fixture API at http://${host}:${port}/`);
  console.log(`  Crops: http://${host}:${port}/v1/crops`);
  if (fixtureToken) {
    console.log(`  Auth: Authorization: Bearer ${fixtureToken}`);
    console.log("  (Disable: FIXTURE_API_TOKEN=off npm run fixtures:api)");
  } else {
    console.log("  Auth: disabled (FIXTURE_API_TOKEN=off)");
  }
  console.log("Pair with npm run dev (API allowlists 127.0.0.1 for HTTP fetch).");
});