#!/usr/bin/env node
/**
 * Refresh public-domain book fixtures (Standard Ebooks HTML → plain text).
 *   npm run fetch:sample-books
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "books");

const books = [
  {
    url: "https://standardebooks.org/ebooks/charles-dickens/a-christmas-carol/text/single-page",
    file: "a-christmas-carol.txt",
  },
  {
    url: "https://standardebooks.org/ebooks/mary-shelley/frankenstein/text/single-page",
    file: "frankenstein.txt",
  },
];

function htmlToText(html) {
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");
  return body
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

for (const book of books) {
  const res = await fetch(book.url, {
    headers: { "User-Agent": "BigBrainFixtureFetch/1.0" },
  });
  if (!res.ok) throw new Error(`${book.url} → ${res.status}`);
  const html = await res.text();
  const text = htmlToText(html);
  if (text.length < 10_000) {
    throw new Error(`Suspiciously short text for ${book.file} (${text.length} chars)`);
  }
  const out = path.join(outDir, book.file);
  writeFileSync(out, text);
  console.log("Wrote", out, text.length, "chars");
}