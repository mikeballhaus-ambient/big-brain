# Unsupported types (v1)

Use these files for negative / edge-case QA.

| File | Purpose |
|------|---------|
| `sample.pdf` | Upload allowed; expect **422** — no extractable text |
| `sample.docx` | Placeholder binary; expect **422** if empty / invalid |

URL acquire accepts **HTTPS** (or dev HTTP with allowlist) HTML pages — see `../http/big-brain-fixture-article.html`.