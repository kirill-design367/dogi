#!/usr/bin/env bash
# Public storefront only. No customer data or test orders.
set -eu
for host in dogibox.shop www.dogibox.shop; do
  for type in A AAAA; do
    records=$(dig +short +time=4 +tries=1 "$host" "$type" | xargs)
    echo "::notice::$host $type $records"
  done
  echo | timeout 12 openssl s_client -showcerts -verify_hostname "$host" -connect "$host:443" -servername "$host" 2>/dev/null > "$RUNNER_TEMP/chain" || true
  cert=$(openssl x509 -noout -issuer -dates < "$RUNNER_TEMP/chain" | tr '\n' ' ')
  echo "::notice::$host $cert, chain $(grep -c 'BEGIN CERTIFICATE' "$RUNNER_TEMP/chain"), $(grep 'Verify return' "$RUNNER_TEMP/chain")"
  for url in "http://$host/" "https://$host/"; do
    status=$(curl -4 -sS --max-time 12 -o /dev/null -w '%{http_code} %{redirect_url}' "$url" || true)
    echo "::notice::$url IPv4 $status"
  done
  if ip -6 route show default | grep -q default; then
    status=$(curl -6 -sS --max-time 12 -o /dev/null -w '%{http_code} %{redirect_url}' "https://$host/" || true)
    echo "::notice::$host IPv6 $status"
  else
    echo "::notice::Runner has no public IPv6 route"
  fi
done
curl -fsS --max-time 15 -D "$RUNNER_TEMP/headers" https://dogibox.shop/ -o "$RUNNER_TEMP/home"
headers=$(grep -Ei '^(HTTP/|content-type:|cache-control:|content-security-policy:|x-robots-tag:|strict-transport-security:)' "$RUNNER_TEMP/headers" | tr -d '\r' | tr '\n' ' ')
echo "::notice::$headers"
revision=$(curl -fsS --max-time 10 "https://dogibox.shop/revision.txt?v=$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT")
if [[ $revision =~ ^[a-f0-9]{40}-[0-9]+-[0-9]+$ ]]; then
  echo "::notice::Live revision $revision"
fi
for ua in 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 360.0.0.0'; do
  status=$(curl -sS --max-time 12 -o /dev/null -w '%{http_code} %{size_download}' -A "$ua" https://dogibox.shop/ || true)
  echo "::notice::Mobile UA $ua — $status"
done
