# Chat UI

## Layout

```
+------------------+------------------------+
| Agent selector   |                        |
| Session list     |   Message thread       |
| (collapsible)    |   (scroll)             |
|                  +------------------------+
|                  | Composer + Send        |
+------------------+------------------------+
| Sources drawer (optional, RAG hits)        |
+--------------------------------------------+
```

## Message types

| Role | Display |
|------|---------|
| User | Right-aligned bubble |
| Assistant | Left-aligned; markdown render |
| System | Hidden (config only) |

## Streaming

- Show typing indicator until first token
- Append tokens to assistant bubble
- On `done` event: enable copy, show sources

## Sources panel (RAG)

When `ragHits` present:

- List: dataset name, source label, snippet
- Click: expand full chunk (debug / trust)

## Agent selector

- Dropdown of agent profiles
- Badge: dataset count attached (“**N knowledge sets**”)
- Quick link: Edit agent
- Primary CTA: **Grow brain** → `/grow` (add knowledge without leaving chat context)

## Brain summary (agent detail or chat sidebar)

- List attached datasets + chunk totals
- “**Adding knowledge does not remove existing datasets.**”

## Provider errors

- Friendly message if runtime LLM unhealthy
- Link to Settings → Runtime

## Future

- Toggle RAG on/off per session
- Export conversation
- Feedback thumbs → eval queue