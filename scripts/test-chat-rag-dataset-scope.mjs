#!/usr/bin/env node
/**
 * Smoke test: chat/stream honors datasetIds subset (requires running API).
 * Usage: node scripts/test-chat-rag-dataset-scope.mjs
 */
const apiBase = process.env.API_URL ?? "http://127.0.0.1:4101";

const companionRes = await fetch(`${apiBase}/api/v1/companion/summary`);
if (!companionRes.ok) {
  console.error("companion summary failed", companionRes.status);
  process.exit(1);
}
const { companion, datasets } = await companionRes.json();
if (datasets.length < 2) {
  console.log("skip: need at least 2 attached datasets");
  process.exit(0);
}

const onlyFirst = [datasets[0].id];
const body = {
  messages: [{ role: "user", content: "frankenstein" }],
  useRag: true,
  datasetIds: onlyFirst,
};

const streamRes = await fetch(`${apiBase}/api/v1/chat/stream`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
  body: JSON.stringify(body),
});
if (!streamRes.ok) {
  console.error("chat stream failed", streamRes.status, await streamRes.text());
  process.exit(1);
}

const text = await streamRes.text();
const hits = [];
for (const line of text.split("\n")) {
  const t = line.trim();
  if (!t.startsWith("data:")) continue;
  try {
    const ev = JSON.parse(t.slice(5).trim());
    if (ev.type === "rag_hits") hits.push(...ev.hits);
    if (ev.type === "done" && ev.ragHits) hits.push(...ev.ragHits);
  } catch {
    /* skip */
  }
}

const uniqueNames = [...new Set(hits.map((h) => h.datasetName))];
const allowed = new Set(onlyFirst);
const bad = hits.filter((h) => !allowed.has(h.datasetId));

if (bad.length) {
  console.error("FAIL: hits from datasets outside request", bad.map((h) => h.datasetName));
  process.exit(1);
}

console.log(
  "OK: rag scoped to",
  datasets.find((d) => d.id === onlyFirst[0])?.name ?? onlyFirst[0],
  uniqueNames.length ? `hits: ${uniqueNames.join(", ")}` : "(no hits)",
);