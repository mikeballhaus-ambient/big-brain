# v2.0-B — Additional example personalities (voices)

**Status:** Planning stub — **not locked.**  
**Roadmap:** [`../plans/v2-roadmap.md`](../plans/v2-roadmap.md) · **v1 voices:** [`personality-voices.md`](personality-voices.md) · **Presets:** `fixtures/personalities/presets.json`

## Problem

v1 seeds **Standard** (plain) and **Storyteller** (dramatic for books). Users see one clear tone contrast but not:

- Professional / technical explainer
- Coaching / Socratic style
- Domain-tied persona (e.g. “field agronomist” on a sample ag pack — pairs with v2.0-A)

v2.0-B adds **preset voices** (description + optional seed JSONL + optional LoRA later) without requiring every user to run Train.

## Goals (draft)

| Goal | Notes |
|------|--------|
| **New presets** | Extend `fixtures/personalities/presets.json` (3–5 voices TBD) |
| **Seed behavior** | `seed:samples` or `seed:personalities` registers presets; no duplicate rows |
| **Agent UX** | Personality picker surfaces presets (related: sample backlog SC3/SC5) |
| **RAG coexistence** | Each preset documents when to stay plain on guide/troubleshooting (Storyteller pattern) |
| **Train optional** | Ship prompt-only first; LoRA artifacts out-of-git unless user trains |

## Non-goals (draft)

- Persona zoo with conflicting facts (still one companion, one agent)
- Bundling large LoRA weights in the public repo by default
- Replacing user-authored voices in `data/models/voices/`

## Requirements (TBD — finalize in review)

- [ ] Preset roster (name, one-line user benefit, tone rules, “plain for guide?” yes/no)
- [ ] Seed JSONL per preset or shared template (`fixtures/training/*-seed.jsonl`)
- [ ] Default active voice on fresh seed (still Standard vs demo personality)
- [ ] UI: gallery vs dropdown only
- [ ] Compatibility with `buildVoiceSystemPrompt` and agent Save flow

## Open questions

1. Prompt-only presets sufficient for v2.0-B ship, or require at least one shipped LoRA?
2. Should presets **auto-attach** datasets (e.g. agronomist + ag pack) or stay tone-only?
3. How do presets interact with **companion global base** and “companion not brief” rules?
4. Export / import preset JSON for user sharing?

## Dependencies

- `apps/api/src/training/ensure-standard-voice.ts`, voice registry store
- `packages/shared/src/voice-defaults.ts`, `companion-voice.ts`
- Personality train pillar (optional LoRA path)

## Acceptance criteria (placeholder)

_Will be checklist items after requirements review._