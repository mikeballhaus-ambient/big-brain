# ECAN spec v1.1 rollout (guardrails + efficiency)

## Why split from v1.0

- **v1.0** is on Zenodo with DOI `10.5281/zenodo.24703888` — keep stable for citations.
- **v1.1** adds **structural assurance** (feedback: audit, drift, spawn) without rewriting v1.0 history.

## Source files

| File | Role |
|------|------|
| `design/ecan/ecan-framework-specification-v1.1.md` | Integrated draft |
| `design/ecan/inquiry-response-guardrails.md` | Email / social replies |
| `design/ecan/ecan-framework-specification-v1.0.md` | Frozen v1.0 editor source |

## New normative content (v1.1)

- §2.4 Prompt guardrails vs structural assurance
- §4.4 Structural guardrails table
- §5.6 OWM provenance + drift mitigation
- §6.x CCP **Audit (pre-exec / pre-commit)**; §6.5–6.6 deterministic gates, zero-spawn
- NCP **assurance** dimension

## Reference implementation (Big Brain)

Product intent: **Big Brain** is the **first reference ECAN implementation** (see `docs/vision.md`). The spec stays product-neutral; Zenodo carries the link:

1. Publish **Big Brain** on GitHub when OWM/CCP/P4 audit are demonstrable enough to invite clones.
2. On Zenodo record **24722824** (or next spec bump): set **Repository URL** to `https://github.com/<org>/big-brain`.
3. Update `zenodo-deposition-metadata.json` `related_identifiers` and run `zenodo-new-version.sh` **only** if you also change the PDF; otherwise edit metadata in the UI.
4. Map planes in a short `docs/ecan-mapping.md` (product repo) for NCP golden tasks.

## Optional next steps

1. Peer pass on §6.5 (profiles: minimal vs high-assurance).
2. Figure: audit boundaries on `fig-02-ccp-sequence.mmd` (v1.1 only).
3. Repository URL on Zenodo when GitHub is live.

## Messaging

Single sentence for inquirers:

*Prompt guardrails try to solve systems problems inside the lexical plane; ECAN enforces assurance on P4 with deterministic audit, provenance-tagged OWM, and zero-spawn topology—same separation that cuts wasted tokens (NCP-E).*