# Screens and routes

## App shell

- **Layout:** sidebar nav + main content (PrimeVue `Sidebar` / `Menu`)
- **Theme:** light/dark toggle in app header (PrimeVue Aura + `.bb-dark` on `<html>`); Tailwind spacing scale
- **Icons:** Font Awesome via global `<FaIcon>`; PrimeVue controls use `#icon` / `#itemicon` slots (not PrimeIcons)

## Routes (Vue Router)

| Path | Name | Purpose |
|------|------|---------|
| `/` | home | Landing — overview and links to main areas |
| `/chat` | chat | **Single agent** conversation (no persona picker) |
| `/chat/:sessionId?` | chat-session | Deep link session |
| `/agent` | agent | Edit the one agent (system prompt, personality, attached datasets) |
| `/companion`, `/agents`, `/agents/:id` | — | **Redirect** → `/agent` (API keeps `/api/v1/companion`) |
| `/datasets` | datasets | List datasets |
| `/datasets/:id` | dataset-detail | Sources, parse profile, status |
| `/datasets/:id/sources/new` | source-wizard | File upload or URL |
| `/datasets/:id/sources/:sourceId` | source-detail | Extract, suggest, preview, jobs |
| `/settings/runtime` | runtime | Embedded LLM + Chroma status, models |
| `/settings/about` | about | Version, docs links |

## Navigation groups

1. **Chat**
2. **Grow brain** → **Acquire** → **Ingest** (pillar stepper on those pages; no separate wizard hub)
3. **Configure** → **Agent**, **Personality**, Datasets (LoRA / tone; singleton, no picker)
4. **Settings** → Runtime

| Path | Name | Purpose |
|------|------|---------|
| `/grow` | — | Redirect → `/grow/acquire` |
| `/grow/acquire` | grow-acquire | Pillar 1 |
| `/grow/ingest/:sourceId?` | grow-ingest | Pillar 2 |
| `/personality` | personality | LoRA / tone tuning (Configure → Personality) |
| `/settings/training`, `/grow/train` | — | Redirect → `/personality` |

## Empty states

| Screen | Empty state |
|--------|-------------|
| Chat | Agent ready; CTA **Grow brain** if no knowledge indexed yet |
| Dataset | CTA: Add source (file or URL) |
| Agent | Link to datasets if none attached; explain additive growth |