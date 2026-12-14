#!/usr/bin/env bash
# Public read-only probes. Never submit credentials, follow redirects or log page content.
set -euo pipefail
host=crm.dogibox.shop
status() {
  local result error=0
  result=$(curl -s --max-time 8 -o /dev/null -w '%{http_code}' "$1") || error=$?
  printf '%s' "$result"
  if (( error )); then printf ' (curl %d)' "$error"; fi
}
tls=$(status "https://$host/")
echo "::notice::CRM $host · HTTPS $tls · /index.php $(status "https://$host/index.php") · /manifest.webmanifest $(status "https://$host/manifest.webmanifest") · HTTP $(status "http://$host/")"
if [[ $tls == *'curl 60'* ]]; then
  echo "::warning::CRM certificate not trusted for $host. Issue and select Let's Encrypt in ISPmanager."
fi
