#!/usr/bin/env bash
set -euo pipefail
host=crm.dogibox.shop
base="https://$host"
echo "::notice::DNS NS $(dig +short dogibox.shop NS | xargs) · $host A $(dig +short "$host" A | xargs) AAAA $(dig +short "$host" AAAA | xargs)"
if ! curl -fsS --max-time 12 -D "$RUNNER_TEMP/crm-head" "$base/" -o "$RUNNER_TEMP/crm-start" || ! grep -q 'DOGI · Управление' "$RUNNER_TEMP/crm-start"; then
  bash scripts/crm-status.sh
  echo "::warning::CRM not available yet. Check A record, website root, PHP 8.4, index.php precedence and TLS on REG.RU."
  exit 0
fi
status=$(curl -sS --max-time 12 -o /dev/null -w '%{http_code}' "$base/index.php?r=state")
if [[ $status != 401 ]]; then
  echo "::error::Unexpected anonymous status $status for CRM state"
  exit 1
fi
rev=$(awk 'tolower($1)=="x-dogi-revision:" {print $2}' "$RUNNER_TEMP/crm-head" | tr -d '\r')
[[ "$rev" =~ ^[0-9a-f]{40}-[0-9]+-[0-9]+$ ]]
asset=$(grep -oE '/assets/index-[a-zA-Z0-9_-]+\.js' "$RUNNER_TEMP/crm-start" | head -1)
curl -fsS --max-time 12 -o /dev/null "$base$asset"
echo "::notice::CRM HTTPS, login, bundle and 401 verified · $rev"
[[ "$rev" == "$(curl -fsS --max-time 10 https://dogibox.shop/revision.txt)" ]]
