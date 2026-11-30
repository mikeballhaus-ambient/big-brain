# Personality training UI

**Not** part of the Grow wizard (Acquire + Ingest only). **Configure → Personality** (`/personality`). Optional behavior tuning alongside Runtime.

## Client state

Pinia store `useRuntimeStore` (`apps/web/src/stores/runtime.ts`) tracks LLM lifecycle from the runtime WebSocket (`stopping` → `starting` → `loading_weights` → `ready`) and whether the current stop/start was **manual** or **voice_switch** (Agent Save / Personality “Use this voice”). Runtime and other screens use this so a probe failure during an intentional restart shows “Restarting…” rather than an unexplained down state.

**App-wide status:** `AppProcessingFloater` (fixed lower-right on every page) shows registered tasks from `useAppProcessingStore` (Agent save, Personality train/install, etc.) and falls back to runtime LLM progress when no task is registered (e.g. manual Start on Runtime).

## Screen sections

### Agent → Chat personality

Dropdown: **Default model voice** + each **ready** trained personality — updates the system prompt preview locally. **Save** applies `useVoice` / `use-default`, writes instructions, and restarts the LLM when the personality changed; progress uses the same indeterminate bar as Personality train/install (WebSocket runtime phases), without unloading the Agent page. Link to Personality to create more. Legacy system prompt upgrade lives under the **Instructions** tab (system prompt) only. **Instructions** and **Knowledge** are PrimeVue tabs on one card below personality.

### Your voices

- **Create new voice** — named adapter the user trains
- List with status + **In use** badge
- Per-voice steps: save chats → prepare → train → install → use
- **Use default model voice** clears active adapter

Unavailable state: single card + link to Agent. See [`personality-voices.md`](personality-voices.md).