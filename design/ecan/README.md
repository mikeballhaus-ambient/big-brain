# ECAN — design documents

**ECAN** (*Externalized Cognition Attention Network*) is a framework for making LLMs **more capable and energy-efficient** by moving working state outside the GPU and orchestrating cognition across explicit **planes**.

**Scope:** The **framework specification** is the canonical external document. Other files here are optional supplements. No named product references in `design/ecan/`.

## Versioning

| Label | Meaning |
|-------|---------|
| **ECAN Framework Specification v1.1** | **Current** editor + export source (`ecan-framework-specification-v1.1.md`) |
| **v1.0** | Historical Zenodo deposits; do not edit for new work |
| `whitepaper.md` | Archived **internal** draft lineage (v0.x); not the version number for citations |

Big Brain **v2.0** in the product roadmap is unrelated — that is *product* planning, not this spec’s version.

## Documents

| File | Audience | Role |
|------|----------|------|
| [**ecan-framework-specification-v1.1.pdf**](ecan-framework-specification-v1.1.pdf) | **Share** | Canonical export — `./export-pdf.sh 1.1` |
| [**ecan-framework-specification-v1.1.md**](ecan-framework-specification-v1.1.md) | Editors | **Primary source** (v1.1) |
| `ecan-framework-specification-v1.0.*` | Archive | Frozen v1.0 lineage only |
| [inquiry-response-guardrails.md](inquiry-response-guardrails.md) | Outreach | Short replies on rogue agents / audit |
| [LICENSE.md](LICENSE.md) | Legal | CC BY 4.0 |
| [zenodo-upload.md](zenodo-upload.md) | Archive | Publish to Zenodo (DOI) |
| [zenodo-page-metadata.md](zenodo-page-metadata.md) | Archive | Notes / Other / description mapping |
| [zenodo-versioning.md](zenodo-versioning.md) | Archive | Version labels & errata policy |
| `zenodo-record.txt` | Archive | [10.5281/zenodo.24703888](https://doi.org/10.5281/zenodo.24703888) (concept; latest [v1.1](https://zenodo.org/records/24722824)) |
| [**colleague-review.md**](colleague-review.md) | Peer review | Feedback packet |
| [executive-summary.md](executive-summary.md) | Optional | Short primer |
| [whitepaper.md](whitepaper.md) | Archive | Internal draft v1.1 (superseded for publication) |
| [energy-quantification.md](energy-quantification.md), [owm-storage-options.md](owm-storage-options.md) | Supplements | Extended detail |

## Vocabulary

| Term | Role |
|------|------|
| **ECAN** | Umbrella — the full approach |
| **SPINE** | P0–P4 topology |
| **OWM** | Offloaded Working Memory (P3) |
| **CCP** | Competence Compiler Pattern |
| **NCP** | Neural Capacity Parity (+ **NCP-E** energy) |