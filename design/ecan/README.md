# ECAN — design documents

**ECAN** (*Externalized Cognition Attention Network*) is a framework for making LLMs **more capable and energy-efficient** by moving working state outside the GPU and orchestrating cognition across explicit **planes**.

**Scope:** The **framework specification** is the canonical external document. Other files here are optional supplements. No named product references in `design/ecan/`.

## Versioning

| Label | Meaning |
|-------|---------|
| **ECAN Framework Specification v1.2** | **Current** editor + export source (`ecan-framework-specification-v1.2.md`) |
| **v1.1** / **v1.0** | Historical Zenodo deposits; do not edit for new work |
| `whitepaper.md` | **Redirect stub** → v1.2 (legacy URL only) |

Big Brain **v2.0** in the product roadmap is unrelated — that is *product* planning, not this spec’s version.

## Documents

| File | Audience | Role |
|------|----------|------|
| [**ecan-framework-specification-v1.2.pdf**](ecan-framework-specification-v1.2.pdf) | **Share** | Canonical export — `./export-pdf.sh 1.2` |
| [**ecan-framework-specification-v1.2.md**](ecan-framework-specification-v1.2.md) | Editors | **Primary source** (v1.2) |
| `ecan-framework-specification-v1.1.*` / `v1.0.*` | Archive | Frozen prior lineages |
| [inquiry-response-guardrails.md](inquiry-response-guardrails.md) | Outreach | Short replies on rogue agents / audit |
| [LICENSE.md](LICENSE.md) | Legal | CC BY 4.0 |
| [zenodo-upload.md](zenodo-upload.md) | Archive | Publish to Zenodo (DOI) |
| [zenodo-page-metadata.md](zenodo-page-metadata.md) | Archive | Notes / Other / description mapping |
| [zenodo-versioning.md](zenodo-versioning.md) | Archive | Version labels & errata policy |
| `zenodo-record.txt` | Archive | [10.5281/zenodo.24703888](https://doi.org/10.5281/zenodo.24703888) (concept; latest published after v1.2 upload) |
| [**colleague-review.md**](colleague-review.md) | Peer review | Feedback packet (maintainer) |
| [executive-summary.md](executive-summary.md) | Optional | Short primer |
| [whitepaper.md](whitepaper.md) | Legacy | Redirect to v1.1 |
| [energy-quantification.md](energy-quantification.md), [owm-storage-options.md](owm-storage-options.md) | Supplements | Extended detail |

## Vocabulary

| Term | Role |
|------|------|
| **ECAN** | Umbrella — the full approach |
| **SPINE** | P0–P4 topology |
| **OWM** | Offloaded Working Memory (P3) |
| **CCP** | Competence Compiler Pattern |
| **NCP** | Neural Capacity Parity (+ **NCP-E** energy) |