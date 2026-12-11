#!/usr/bin/env bash
set -euo pipefail
op=$1 id=$2 doc=$3 php=$4
[[ "$id" =~ ^[a-f0-9]{40}-[0-9]+-[0-9]+$ ]]
[[ $doc == /* ]] || doc="$HOME/$doc"
doc=$(realpath -e "$doc")
private="$HOME/.dogi"
mkdir -p "$private"
chmod 700 "$private"
exec 9>"$private/publish.lock"
flock -w 30 9
rules="$doc/.htaccess"
active=""
if [[ -f $rules ]]; then
  read -r marker tag active < "$rules" || true
  if [[ $marker != '#' || $tag != DOGI || ! $active =~ ^[0-9a-f]{40}-[0-9]+-[0-9]+$ ]]; then
    echo 'Existing .htaccess belongs to hosting or another site. Back it up and merge required settings before first deployment.' >&2
    exit 1
  fi
fi
if [[ $op == rollback ]]; then
  id=$(cat "$private/previous")
  [[ "$id" =~ ^[a-f0-9]{40}-[0-9]+-[0-9]+$ ]]
else
  [[ "$op" == deploy ]]
  pkg="$private/incoming/$id"
  src="$private/releases/$id"
  trap 'unlink "$pkg/db.json" 2>/dev/null || true' EXIT
  mkdir -p "$src" "$doc/dogi-builds"
  tar xzf "$pkg/site.tgz" -C "$src"
  "$php" -r 'exit(PHP_VERSION_ID>=80300 && extension_loaded("pdo_mysql") && extension_loaded("sodium") ? 0 : 1);'
  "$php" "$src/server/hosting-config.php" "$private" "$pkg/db.json" "$src/server/local.php"
  "$php" "$src/server/migrate.php"
  mkdir "$doc/dogi-builds/$id"
  cp -R "$src/dist/." "$doc/dogi-builds/$id/"
  "$php" -r 'file_put_contents($argv[1],"<?php require ".var_export($argv[2],true).";\n");' "$doc/dogi-builds/$id/api/index.php" "$src/dist/api/index.php"
  printf '%s\n' "$id" > "$doc/dogi-builds/$id/revision.txt"
  unlink "$pkg/site.tgz"
fi
base=https://dogibox.shop
health() {
  local url=$1
  [[ $(curl -fsS --max-time 15 "$url/revision.txt?v=$id") == "$id" ]] &&
    curl -fsS --max-time 15 "$url/api/index.php?r=products" | "$php" -r '$p=json_decode(stream_get_contents(STDIN),true);exit(array_column($p??[],"id")===["dogi.01","dogi.02","dogi.03"]?0:1);' &&
    curl -fsS --max-time 15 "$url/?v=$id" | grep -Fq "/dogi-builds/$id/assets/"
}
health "$base/dogi-builds/$id"
tmp=$(mktemp "$doc/.dogi-rules.XXXXXX")
cat > "$tmp" <<RULES
# DOGI $id
Options -Indexes
RewriteEngine On
RewriteRule ^(?:dogi-builds/|\\.well-known/) - [L]
RewriteRule ^(.*)$ dogi-builds/$id/\$1 [L]
RULES
chmod 644 "$tmp"
if [[ -n $active ]]; then cp "$rules" "$private/before-switch"; fi
mv -f "$tmp" "$rules"
if ! health "$base"; then
  if [[ -n $active ]]; then cp "$private/before-switch" "$doc/.dogi-restore" && mv -f "$doc/.dogi-restore" "$rules"; else unlink "$rules"; fi
  echo 'Health check failed; restored original routing.' >&2
  exit 1
fi
if [[ -n $active ]]; then printf '%s\n' "$active" > "$private/previous"; fi
echo "https://dogibox.shop — $id"
