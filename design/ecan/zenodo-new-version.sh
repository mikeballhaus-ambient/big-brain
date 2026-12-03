#!/usr/bin/env bash
# New version on existing Zenodo concept (upload PDF + zenodo .md, then publish).
# Usage: ./zenodo-new-version.sh [1.0|1.1|1.2]   (default: 1.2)
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

VERSION="${1:-1.2}"
PDF="$DIR/ecan-framework-specification-v${VERSION}.pdf"
MD="$DIR/ecan-framework-specification-v${VERSION}-zenodo.md"
PDF_KEY="ecan-framework-specification-v${VERSION}.pdf"
MD_KEY="ecan-framework-specification-v${VERSION}.md"
META="$DIR/zenodo-deposition-metadata.json"
RECORD_FILE="$DIR/zenodo-record.txt"
TOKEN_FILE="$DIR/.zenodo-token"

# Latest published record id (deposition id for newversion)
PARENT_RECORD_ID="${ZENODO_PARENT_RECORD_ID:-}"
if [[ -z "$PARENT_RECORD_ID" ]] && [[ -f "$RECORD_FILE" ]]; then
  PARENT_RECORD_ID="$(grep -E '^latest_version_record=' "$RECORD_FILE" | tail -1 | sed 's/.*records\///' | tr -d '\r')"
fi
if [[ -z "$PARENT_RECORD_ID" ]]; then
  PARENT_RECORD_ID="24704063"
fi

if [[ -z "${ZENODO_ACCESS_TOKEN:-}" ]] && [[ -f "$TOKEN_FILE" ]]; then
  ZENODO_ACCESS_TOKEN="$(tr -d '[:space:]' < "$TOKEN_FILE")"
fi
if [[ -z "${ZENODO_ACCESS_TOKEN:-}" ]]; then
  echo "Missing Zenodo token (see zenodo-upload.md)." >&2
  exit 1
fi

if [[ ! -f "$PDF" ]]; then
  echo "Missing $PDF. Run ./export-pdf.sh $VERSION first." >&2
  exit 1
fi
if [[ ! -f "$MD" ]]; then
  echo "Missing $MD. Run ./export-pdf.sh $VERSION first." >&2
  exit 1
fi
if [[ ! -f "$META" ]]; then
  echo "Missing $META" >&2
  exit 1
fi

API="https://zenodo.org/api"
UA="ECAN-Framework-Spec/${VERSION} (Ambient Technology Group; mikeballhaus@hotmail.com)"
AUTH=(-H "Authorization: Bearer $ZENODO_ACCESS_TOKEN" -H "User-Agent: $UA")

echo "Creating new version from record $PARENT_RECORD_ID..."
NEW_JSON="$(curl -sf "${AUTH[@]}" -X POST \
  "$API/deposit/depositions/${PARENT_RECORD_ID}/actions/newversion")"

DEPOSITION_ID="$(printf '%s' "$NEW_JSON" | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")"
RECORD_ID="$(printf '%s' "$NEW_JSON" | python3 -c "import sys,json; print(json.load(sys.stdin)['record_id'])")"
BUCKET="$(printf '%s' "$NEW_JSON" | python3 -c "import sys,json; print(json.load(sys.stdin)['links']['bucket'])")"
MD_UPLOAD="$(mktemp)"
sed "s/__ZENODO_RECORD_ID__/${RECORD_ID}/g" "$MD" > "$MD_UPLOAD"

echo "Updating metadata (version $VERSION) on deposition $DEPOSITION_ID..."
curl -sf "${AUTH[@]}" -X PUT -H "Content-Type: application/json" \
  --data-binary @"$META" \
  "$API/deposit/depositions/${DEPOSITION_ID}"

echo "Uploading $PDF_KEY, $MD_KEY, and figure PNGs..."
curl -sf "${AUTH[@]}" -X PUT \
  -H "Content-Type: application/octet-stream" \
  --data-binary @"$PDF" \
  "$BUCKET/$PDF_KEY"

curl -sf "${AUTH[@]}" -X PUT \
  -H "Content-Type: application/octet-stream" \
  --data-binary @"$MD_UPLOAD" \
  "$BUCKET/$MD_KEY"

for fig in "$DIR"/figures/fig-*.png; do
  [[ -f "$fig" ]] || continue
  base="$(basename "$fig")"
  echo "  → $base"
  if ! curl -fS "${AUTH[@]}" -X PUT \
    -H "Content-Type: application/octet-stream" \
    --data-binary @"$fig" \
    "$BUCKET/$base"; then
    echo "Warning: failed to upload $base" >&2
    rm -f "$MD_UPLOAD"
    exit 1
  fi
done
rm -f "$MD_UPLOAD"

echo "Publishing..."
PUBLISH_JSON="$(curl -sf "${AUTH[@]}" -X POST \
  "$API/deposit/depositions/${DEPOSITION_ID}/actions/publish")"

RECORD_ID="$(printf '%s' "$PUBLISH_JSON" | python3 -c "import sys,json; print(json.load(sys.stdin)['record_id'])")"
DOI="$(printf '%s' "$PUBLISH_JSON" | python3 -c "import sys,json; print(json.load(sys.stdin).get('doi',''))")"
RECORD_URL="https://zenodo.org/records/${RECORD_ID}"

echo ""
echo "Published version."
echo "  Record: $RECORD_URL"
echo "  DOI:    $DOI"
echo "  Concept: https://doi.org/10.5281/zenodo.24703888"

META_VERSION="$(python3 -c "import json; print(json.load(open('$META'))['metadata']['version'])")"
{
  echo "version_${RECORD_ID}_doi=$DOI"
  echo "version_${RECORD_ID}_record=$RECORD_URL"
  echo "version_${RECORD_ID}_spec=$META_VERSION"
  echo "published_${RECORD_ID}_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "latest_spec_version=$META_VERSION"
  echo "latest_version_doi=$DOI"
  echo "latest_version_record=$RECORD_URL"
} >> "$RECORD_FILE"