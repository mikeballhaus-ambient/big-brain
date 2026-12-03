#!/usr/bin/env bash
# Export ecan-framework-specification-v*.md → PDF (pandoc + xelatex + mermaid figures)
# Usage: ./export-pdf.sh [1.0|1.1|1.2]   (default: 1.0)
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

VERSION="${1:-1.0}"
SPEC_MD="ecan-framework-specification-v${VERSION}.md"
SPEC_PDF="ecan-framework-specification-v${VERSION}.pdf"
ZENODO_MD="ecan-framework-specification-v${VERSION}-zenodo.md"

if [[ ! -f "$SPEC_MD" ]]; then
  echo "Missing $SPEC_MD" >&2
  exit 1
fi

if ! command -v pandoc >/dev/null 2>&1; then
  echo "Install pandoc and texlive-xetex (see README.md)." >&2
  exit 1
fi

echo "Rendering Mermaid figures..."
for mmd in figures/*.mmd; do
  base="${mmd%.mmd}"
  npx --yes @mermaid-js/mermaid-cli@11.4.0 \
    -p figures/puppeteer-config.json \
    -i "$mmd" -o "${base}.png" -b white -w 1400
done

echo "Building PDF from $SPEC_MD..."
pandoc "$SPEC_MD" -o "$SPEC_PDF" \
  --pdf-engine=xelatex \
  -V documentclass=article \
  -H figures/pdf-layout.tex \
  --highlight-style=tango \
  --resource-path=.:figures \
  --from=markdown+yaml_metadata_block

echo "Wrote: $DIR/$SPEC_PDF"

# Zenodo-friendly markdown (no YAML — avoids raw "toc: true" in file viewers)
export ECAN_SPEC_MD="$SPEC_MD"
export ECAN_ZENODO_MD="$ZENODO_MD"
export ECAN_VERSION="$VERSION"
python3 <<'PY'
import os
import re
from pathlib import Path

CONCEPT_DOI = "10.5281/zenodo.24703888"
spec_name = os.environ["ECAN_SPEC_MD"]
zenodo_name = os.environ["ECAN_ZENODO_MD"]
version = os.environ["ECAN_VERSION"]

def split_front_matter(text: str) -> tuple[str, str]:
    if not text.startswith("---\n"):
        return "", text
    end = text.find("\n---\n", 4)
    if end == -1:
        return "", text
    return text[4:end], text[end + len("\n---\n") :]

def extract_abstract(fm: str) -> str:
    lines = fm.splitlines()
    out: list[str] = []
    in_abstract = False
    for line in lines:
        if not in_abstract:
            if line.strip().startswith("abstract:"):
                rest = line.split("abstract:", 1)[1].strip()
                if rest == "|":
                    in_abstract = True
                elif rest:
                    out.append(rest)
            continue
        if line and not line[0].isspace():
            break
        out.append(line.strip())
    return "\n\n".join(p for p in out if p)

def latex_to_md(text: str) -> str:
    text = re.sub(r"\\textbf\{([^}]*)\}", r"**\1**", text)
    text = text.replace(r"\%", "%")
    text = re.sub(r"([^-])--([^-])", r"\1—\2", text)
    text = text.replace("---", "—")
    return text

def strip_latex_math(body: str) -> str:
    """Zenodo/GitHub viewers do not render LaTeX — collapse any leftover math."""

    def block_repl(m: re.Match[str]) -> str:
        inner = m.group(1).strip()
        inner = re.sub(r"\\mathrm\{([^}]*)\}", r"\1", inner)
        inner = re.sub(r"\\text\{([^}]*)\}", r"\1", inner)
        inner = inner.replace(r"\sum", "Σ").replace(r"\approx", "≈")
        inner = re.sub(r"_\{([^}]*)\}", r"_\1", inner)
        inner = inner.replace("..", "–")
        return f"> {inner}"

    body = re.sub(r"\$\$([\s\S]*?)\$\$", block_repl, body)
    body = body.replace(r"\varepsilon", "ε")
    body = re.sub(r"\$([^$]+)\$", r"\1", body)
    return body

def embed_figures_for_zenodo(body: str) -> str:
    """Zenodo md preview drops ![](...) tags — link to flat PNG files on the same record."""
    placeholder = "__ZENODO_RECORD_ID__"

    def repl(m: re.Match[str]) -> str:
        alt = m.group(1)
        rel = m.group(2)
        flat = Path(rel).name
        if not Path(rel).is_file():
            return m.group(0)
        url = f"https://zenodo.org/records/{placeholder}/files/{flat}?download=1"
        return (
            f"**Figure — {alt}**\n\n"
            f"[Download `{flat}`]({url}) · figures also appear in the **PDF** on this record.\n"
        )

    return re.sub(r"!\[([^\]]*)\]\((figures/[^)]+\.png)\)", repl, body)

src = Path(spec_name).read_text(encoding="utf-8")
fm, body = split_front_matter(src)
abstract = latex_to_md(extract_abstract(fm))
body = strip_latex_math(body)
body = embed_figures_for_zenodo(body)
header = f"""# ECAN: Externalized Cognition Attention Network for Efficient LLM Agents

**Framework Specification version {version}** · Michael Ballhaus · Ambient Technology Group  
**DOI:** [{CONCEPT_DOI}](https://doi.org/{CONCEPT_DOI}) · **License:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

"""
abstract_block = f"## Abstract\n\n{abstract}\n\n---\n\n" if abstract else ""
Path(zenodo_name).write_text(header + abstract_block + body.lstrip(), encoding="utf-8")
PY
echo "Wrote: $DIR/$ZENODO_MD"