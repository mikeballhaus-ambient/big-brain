#!/usr/bin/env bash
# Publish ecan-framework-specification-v1.0 to Zenodo (production).
# Requires personal access token with deposit:write + deposit:actions.
# https://zenodo.org/account/settings/applications/tokens/new/
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

TOKEN_FILE="$DIR/.zenodo-token"
PDF="$DIR/ecan-framework-specification-v1.0.pdf"
MD="$DIR/ecan-framework-specification-v1.0-zenodo.md"
META="$DIR/zenodo-deposition-metadata.json"

if [[ -z "${ZENODO_ACCESS_TOKEN:-}" ]] && [[ -f "$TOKEN_FILE" ]]; then
  ZENODO_ACCESS_TOKEN="$(tr -d '[:space:]' < "$TOKEN_FILE")"
fi

if [[ -z "${ZENODO_ACCESS_TOKEN:-}" ]]; then
  echo "Missing Zenodo token." >&2
  echo "Create https://zenodo.org/account/settings/applications/tokens/new/" >&2
  echo "  Scopes: deposit:write, deposit:actions" >&2
  echo "Then either:" >&2
  echo "  export ZENODO_ACCESS_TOKEN='...'" >&2
  echo "  echo '...' > $TOKEN_FILE   # gitignored" >&2
  exit 1
fi

if [[ ! -f "$PDF" ]]; then
  echo "Missing PDF. Run ./export-pdf.sh first." >&2
  exit 1
fi

if [[ ! -f "$MD" ]]; then
  echo "Missing $MD. Run ./export-pdf.sh first." >&2
  exit 1
fi

API="https://zenodo.org/api"
UA="ECAN-Framework-Spec/1.0 (Ambient Technology Group; mikeballhaus@hotmail.com)"
AUTH=(-H "Authorization: Bearer $ZENODO_ACCESS_TOKEN" -H "User-Agent: $UA")

echo "Creating deposition..."
DEPOSIT_JSON="$(curl -sf "${AUTH[@]}" -H "Content-Type: application/json" \
  -X POST "$API/deposit/depositions" \
  --data-binary @"$META")"

DEPOSITION_ID="$(printf '%s' "$DEPOSIT_JSON" | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")"
BUCKET="$(printf '%s' "$DEPOSIT_JSON" | python3 -c "import sys,json; print(json.load(sys.stdin)['links']['bucket'])")"

echo "Uploading PDF (deposition $DEPOSITION_ID)..."
curl -sf "${AUTH[@]}" -X PUT \
  -H "Content-Type: application/octet-stream" \
  --data-binary @"$PDF" \
  "$BUCKET/ecan-framework-specification-v1.0.pdf"

echo "Uploading markdown source..."
curl -sf "${AUTH[@]}" -X PUT \
  -H "Content-Type: application/octet-stream" \
  --data-binary @"$MD" \
  "$BUCKET/ecan-framework-specification-v1.0.md"

echo "Publishing..."
PUBLISH_JSON="$(curl -sf "${AUTH[@]}" -X POST \
  "$API/deposit/depositions/${DEPOSITION_ID}/actions/publish")"

RECORD_URL="$(printf '%s' "$PUBLISH_JSON" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('links',{}).get('record_html', d.get('doi_url','')))")"
DOI="$(printf '%s' "$PUBLISH_JSON" | python3 -c "import sys,json; print(json.load(sys.stdin).get('doi',''))")"
DOI_URL="$(printf '%s' "$PUBLISH_JSON" | python3 -c "import sys,json; print(json.load(sys.stdin).get('doi_url',''))")"

echo ""
echo "Published."
echo "  Record: $RECORD_URL"
echo "  DOI:    $DOI"
echo "  DOI URL: $DOI_URL"

# Public visibility check (no auth)
if [[ -n "$DOI_URL" ]]; then
  HTTP_CODE="$(curl -s -o /dev/null -w '%{http_code}' -L "$DOI_URL" || true)"
  echo "  Public HTTP check: $HTTP_CODE"
fi

# Save for repo docs (no token)
cat > "$DIR/zenodo-record.txt" <<EOF
published_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)
deposition_id=$DEPOSITION_ID
doi=$DOI
doi_url=$DOI_URL
record_url=$RECORD_URL
EOF

echo "Saved: $DIR/zenodo-record.txt"