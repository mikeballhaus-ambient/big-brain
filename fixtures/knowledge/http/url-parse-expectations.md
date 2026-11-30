# URL HTML fixture — parse expectations

Served at `http://127.0.0.1:9080/big-brain-fixture-article.html` (`npm run fixtures:http`).

The page mimics a typical CMS article (nav, ads, sidebar, footer, JSON-LD, analytics). v1 extraction is **tag-strip** in `apps/api/src/fetch/safe-url-fetch.ts` (`htmlToText`), not Readability yet.

## Should appear in extract

| Signal | Why |
|--------|-----|
| Title: **Cover crops for small vegetable farms** | `<title>` |
| **crimson clover** | Article body |
| **three-year rotation block** | Article body |
| **Nightshades (tomato, pepper)** | Table cell |
| **Crimson clover under-sown in September** | Table cell |
| **FIXTURE-URL-7k2m** | Seed / smoke marker |
| Quote about **soil microbiome** | `<blockquote>` |
| Buckwheat **45 days** | Ordered list |

## Should not appear (stripped with scripts/styles)

| Signal | Source |
|--------|--------|
| `TRACKING_BEACON_9f3a` | Inline `<script>` |
| `LD_JSON_SECRET_PHRASE_DO_NOT_INDEX` | JSON-LD `<script>` |
| `STYLE_INJECTION_XYZ` | CSS `content:` only (never in DOM text; regression if it shows) |

## Known v1 limitations (expected noise)

Navigation links (`Home`, `Shop`, …), sidebar “Popular this week”, sponsored line, footer legal text, and form labels are **not** removed yet—they appear in the flat extract. That noise is intentional for QA until Readability (see `docs/ingestion-parse-assistant.md`).

`img` **alt** text is dropped today because tags are removed without reading attributes.

## Automated check

```bash
npm run test:url-parse
```