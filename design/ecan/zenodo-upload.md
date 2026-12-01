# Zenodo — ECAN Framework Specification

One-time setup. Prefer **`zenodo-new-version.sh`** on the existing concept; use **`zenodo-publish.sh`** only for a brand-new deposition.

## 1. Zenodo account

Register at https://zenodo.org if needed.

## 2. Personal access token

https://zenodo.org/account/settings/applications/tokens/new/

Scopes:

- `deposit:write`
- `deposit:actions`

**Do not commit the token.** Either:

```bash
export ZENODO_ACCESS_TOKEN='paste-token-here'
```

or (gitignored):

```bash
echo 'paste-token-here' > design/ecan/.zenodo-token
chmod 600 design/ecan/.zenodo-token
```

## 3. Publish

```bash
cd design/ecan
./export-pdf.sh          # if PDF changed
./zenodo-publish.sh
```

Writes **`zenodo-record.txt`** (DOI, public URL) — safe to commit that file after publish.

## 4. Fix a published upload

The PDF is the **canonical** readable copy. The uploaded `.md` is for source; it must **not** contain Pandoc YAML (viewers may show `toc: true` as text). `export-pdf.sh` writes `ecan-framework-specification-v*-zenodo.md` for upload (plain math, **download links** to figure PNGs on the same record).

Zenodo’s Markdown preview often **does not render** inline `![](...)` at all. The export replaces figure tags with **links** to `fig-*.png`; `zenodo-new-version.sh` substitutes the record id and uploads `figures/fig-*.png` alongside the PDF and `.md`. For inline graphics in the browser, open the **PDF** (canonical).

**Do not use version 1 markdown** ([24703889](https://zenodo.org/records/24703889)) — it was the raw Pandoc source (`\textbf{Keywords:}`, `toc: true`, etc.). Use the **concept DOI** [10.5281/zenodo.24703888](https://doi.org/10.5281/zenodo.24703888) or latest record [24703977](https://zenodo.org/records/24703977).

To replace files on the existing concept (creates **version N+1**; older versions stay visible):

```bash
./export-pdf.sh 1.1    # or 1.0
./zenodo-new-version.sh 1.1
```

Update `zenodo-deposition-metadata.json` (`version`, `title`, `description`) before publishing a new spec version. Upload filenames include the version (`ecan-framework-specification-v1.1.pdf`). **Concept DOI** `10.5281/zenodo.24703888` always resolves to **latest**; cite a specific version DOI when pinning releases.

## Repository URL (reference implementation)

Use Zenodo **Repository URL** (and/or **Related identifiers** in the API) for the **open-source reference app** — not for a GitHub org in **Affiliation**.

| Field | Use for |
|-------|---------|
| **Affiliation** | `Ambient Technology Group` |
| **Repository URL** | Public **Big Brain** repo once ECAN-shaped runtime is shareable |
| **Notes** (`metadata.notes`) | Implementation elevator (pattern, CCP, P4, adopter context) — see `zenodo-page-metadata.md` |
| **Other** (`additional_descriptions`, type `other`) | `Correspondence: …` only — not mixed into Notes |

Field mapping: [`zenodo-page-metadata.md`](zenodo-page-metadata.md). Source of truth for scripts: [`zenodo-deposition-metadata.json`](zenodo-deposition-metadata.json).

Edit the live record under **Basic information** when changing Notes, Other, Repository URL, or description—**no new version** required for metadata-only updates.

Before **`zenodo-new-version.sh`**: update `zenodo-deposition-metadata.json` (`version`, `title`, `description`, `notes`, `additional_descriptions`) so the next deposit does not overwrite your Zenodo page with old text.