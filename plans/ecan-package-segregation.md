# ECAN package segregation

**Status:** Phase C done — Big Brain consumes `@ecan-framework/*@^0.1.0` from npm

Big Brain remains the **reference app**. ECAN is an **independent framework library** that Big Brain consumes.

## End state (locked)

| Repo | Owns |
|------|------|
| **`ecan`** (framework) | Spec + `@ecan-framework/core` + `@ecan-framework/node`; versioned releases |
| **`big-brain`** (product) | Companion app, Compose runtime, product schemas, UI; depends on `@ecan-framework/*` |

## Consumption (current)

Big Brain depends on published packages:

- `@ecan-framework/core`: `^0.1.0`
- `@ecan-framework/node`: `^0.1.0`

**GitHub:** https://github.com/mikeballhaus-ambient/ecan-framework  
**npm:** https://www.npmjs.com/org/ecan-framework  

Optional sibling checkout (`~/projects/ecan` → `/workspaces/ecan`) is for framework development only. To test unpublished changes in Big Brain, temporarily switch deps back to `file:../../../ecan/packages/...` or use `npm link`.

## Phases

| Phase | Deliverable | Status |
|-------|-------------|--------|
| **A** | Extract `@ecan-framework/core` | **Done** |
| **B** | Decouple product ids + `@ecan-framework/node` + publish metadata | **Done** |
| **B2** | Sibling folder + `file:` deps (pre-npm test) | **Done** |
| **C** | GitHub remote for `ecan-framework` + npm publish; Big Brain semver deps | **Done** (`@ecan-framework/*@0.1.0`) |

### Phase B checklist

- [x] Document end-state dual-repo goal (this file)
- [x] No Big Brain sample UUIDs / display names inside `@ecan-framework/core`
- [x] No hard-coded `bb.*` competence id prefixes or defaults inside `@ecan-framework/core` (product wrappers in `@big-brain/shared`)
- [x] Framework schemas accept vendor-neutral competence ids
- [x] `packages/ecan-node` — SQLite OWM stores, audits, signing (`configureEcanSqlite`); API keeps Env/chat wrappers + re-export shims
- [x] CI build of `@ecan-framework/core` / `@ecan-framework/node` in isolation (`.github/workflows/ecan-packages.yml`); changelog + `files`/`publishConfig`
- [ ] Further extract: lab/catalog seed stores, hold stores (still product-schema coupled in API)
- [x] Drop `private: true` when publishing to a registry

### Phase C checklist

- [x] Publish `@ecan-framework/core` and `@ecan-framework/node` from the ECAN repo
- [x] Big Brain replaces workspace deps with semver ranges (`^0.1.0`)
- [ ] Spec / Zenodo repository URL points at the ECAN repo
- [x] Remove in-tree / file: `packages/ecan-*` from Big Brain

## Import rules (now)

| Layer | May import |
|-------|------------|
| `@ecan-framework/core` | zod only; **no** `@big-brain/*`, no Fastify/SQLite/Vue |
| `@ecan-framework/node` | `@ecan-framework/core` + `better-sqlite3`; **no** `@big-brain/*` / Fastify |
| `@big-brain/shared` | `@ecan-framework/core` + product schemas/defaults |
| `apps/api` ECAN runtime | `@big-brain/shared` + `@ecan-framework/node` |
| External apps | `@ecan-framework/core` and/or `@ecan-framework/node` |

Product code may import from `@big-brain/shared` (re-exports) or directly from `@ecan-framework/*`.

## Related

- [`../docs/ecan-mapping.md`](../docs/ecan-mapping.md) — in-app SPINE/OWM map + package table
- Sibling repo: `/workspaces/ecan` (or host clone next to `big-brain`)
- Spec (also copied into sibling): [`../design/ecan/ecan-framework-specification-v1.1.md`](../design/ecan/ecan-framework-specification-v1.1.md)
