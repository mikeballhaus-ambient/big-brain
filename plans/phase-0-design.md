# Phase 0 — Design

**Status:** ✅ **Complete** (November 2026) — ready for Phase 1 scaffold.

**Goal:** Agree what we’re building before `package.json`.

## Deliverables

- [x] `README.md` — charter + agent entrypoints
- [x] `docs/*` — architecture, runtime, compound knowledge, training, security, glossary, roadmap, testing stub
- [x] `design/*` — configuration journey, wizards, routes, API stubs, docker stack, onboarding, train UI
- [x] `plans/*` — backlog, handoff, documentation-map, phases, open decisions (defaults)
- [x] `runtime/compose/` — stub compose + `.env.example`
- [x] Agent bootstrap: `AGENTS.md`, `CLAUDE.md`, `.cursorrules`, `.cursor/rules/`
- [x] Own git repo; parent `LLM_Workspace` gitignores `big-brain/`
- [x] Stepped config: Acquire → Ingest → Train; additive big brain
- [x] Docker on WSL2 as sole deployment path
- [x] Embedded llm + chroma (no LM Studio product path)

## Exit criteria → Phase 1 ✅

1. [x] Open decisions have defaults in [`open-decisions.md`](open-decisions.md) + [`../docs/tech-stack.md`](../docs/tech-stack.md)
2. [x] v1 URL = single URL only (crawl deferred)
3. [x] Vector store = Chroma in compose
4. [x] Ingest requires user **Approve** before index
5. [x] Agent handoff: [`cursor-session-handoff.md`](cursor-session-handoff.md) + [`documentation-map.md`](documentation-map.md)

## Out of scope (by design)

- Wireframes / Figma, OpenAPI YAML, application source, git remote, CI

## Next

[`phase-1-scaffold.md`](phase-1-scaffold.md)