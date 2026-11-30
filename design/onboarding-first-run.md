# Onboarding — first run

Shown after first successful `docker compose up` or when `companion_onboarded` flag is false in SQLite.

## Steps (PrimeVue Steps)

| # | Title | Content | Action |
|---|-------|---------|--------|
| 0 | Welcome | Big Brain = chat + **growable** knowledge; stepped configure | Next |
| 1 | Runtime | Show `runtime/status`; must be green | Retry / docs link |
| 2 | Your companion | Create default agent **Companion** (editable name) | Save |
| 3 | First knowledge | Shortcut into **Grow brain** pillar 1 (suggest one MD/URL) | Start grow |
| 4 | *(optional)* Train | “Skip — RAG is enough for most people” | Skip \| Learn more |
| 5 | Chat | Land on `/chat` with Companion selected | Done |

## Persistence

- `workspace.companionAgentId`
- `workspace.onboardingCompletedAt`

## Re-entry

Settings → **Replay onboarding** (does not delete data).

## Copy (compound)

Step 3 lead: “You can add more knowledge anytime. **New data adds to your brain; it does not replace what you already indexed.**”