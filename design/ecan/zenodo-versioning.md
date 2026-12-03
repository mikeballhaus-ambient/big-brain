# Zenodo version naming (ECAN spec)

## Why the list looks uneven

Zenodo shows **every “New version”** on the concept record. Ours:

| Deposit order | What it was | Ideal `metadata.version` | What reviewers see today |
|---------------|-------------|--------------------------|---------------------------|
| 1 | First publish | `1.0` | **1.0** |
| 2 | Fixed markdown (no YAML leak) | `1.0.1` | Often **v2** (deposit index) |
| 3 | Md + abstract errata | `1.0.2` | Often **v3** |
| 4 | Framework spec **1.1** | `1.1` | **1.1** |
| 5 | **1.1** md erratum (plain math) | `1.1.1` | **1.1.1** |
| 6 | **1.1** md erratum (figures: PNGs + download links) | `1.1.3` | **1.1.3** |
| 7 | Framework spec **1.2** (reference NCP-E results) | `1.2` | **1.2** |

v2/v3 were **file corrections**, not new specifications. We did not bump `metadata.version` then, so Zenodo may label them **v2** / **v3** in the sidebar instead of **1.0.1** / **1.0.2**. That reads as unprofessional but is **cosmetic**—each snapshot is still a valid DOI.

**You cannot remove** old versions from the concept. **You can** edit published metadata on Zenodo (per record) if you want labels **1.0.1** and **1.0.2** and clearer titles, e.g. “Framework Specification v1.0.1 (markdown erratum)”.

## Policy (from next publish onward)

1. **Spec semver only in `metadata.version`:** `1.0`, `1.1`, `1.2` — no `v` prefix, no bare `v2`.
2. **New Zenodo version only when:**
   - **Minor/major** spec change → `1.1`, `1.2`, …
   - **Erratum** (PDF/md fix, no content change) → patch: `1.0.1`, `1.1.1`, …
3. **Title** matches: `… Framework Specification v1.1` (same string as `version`).
4. **Filenames** match: `ecan-framework-specification-v1.1.pdf` / `.md`.
5. **Citations:** [concept DOI](https://doi.org/10.5281/zenodo.24703888) for “current”; version DOI when pinning (`10.5281/zenodo.24722824` for 1.1).

## Optional cleanup (manual, Zenodo UI)

On records **24703977** and **24704063** (if you still manage them):

- Set **Version** to `1.0.1` and `1.0.2`
- Adjust **Title** or **Description** to note “erratum; same specification as 1.0”

Latest **1.1** record is the public face; concept DOI resolves there.