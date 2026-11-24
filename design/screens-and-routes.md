# Screens and routes

## App shell

- **Layout:** sidebar nav + main content (PrimeVue `Sidebar` / `Menu`)
- **Theme:** light/dark toggle (later); Tailwind spacing scale

## Routes (Vue Router)

| Path | Name | Purpose |
|------|------|---------|
| `/` | home | Redirect → `/chat` |
| `/chat` | chat | Agent picker + conversation |
| `/chat/:sessionId?` | chat-session | Deep link session |
| `/agents` | agents | List agent profiles |
| `/agents/:id` | agent-edit | Prompt, datasets, model params |
| `/datasets` | datasets | List datasets |
| `/datasets/:id` | dataset-detail | Sources, parse profile, status |
| `/datasets/:id/sources/new` | source-wizard | File upload or URL |
| `/datasets/:id/sources/:sourceId` | source-detail | Extract, suggest, preview, jobs |
| `/settings/runtime` | runtime | Embedded LLM + Chroma status, models |
| `/settings/about` | about | Version, docs links |

## Navigation groups

1. **Chat**
2. **Grow brain** → stepped wizard (`/grow`) — Acquire → Ingest → optional Train
3. **Configure** → Agents, Datasets (power users)
4. **Settings** → Runtime

| Path | Name | Purpose |
|------|------|---------|
| `/grow` | grow-wizard | Main stepped configuration journey |
| `/grow/acquire` | grow-acquire | Pillar 1 |
| `/grow/ingest/:sourceId?` | grow-ingest | Pillar 2 |
| `/grow/train` | grow-train | Pillar 3 (optional) |

## Empty states

| Screen | Empty state |
|--------|-------------|
| Chat | “Create an agent or pick one” |
| Dataset | CTA: Add source (file or URL) |
| Agent edit | Link to datasets with none attached warning |