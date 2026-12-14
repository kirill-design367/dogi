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
    if [[ -e $private/hosting.htaccess ]]; then
      cmp -s "$rules" "$private/hosting.htaccess" || { echo 'Hosting rules changed. Existing site preserved.' >&2; exit 1; }
    else
      cp -p "$rules" "$private/hosting.htaccess"
    fi
    active=""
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
  if [[ -s "$pkg/db.json" ]]; then
    "$php" "$src/server/hosting-config.php" "$private" "$pkg/db.json" "$src/server/local.php"
  elif [[ -n $active && -s "$private/releases/$active/server/local.php" ]]; then
    install -m 600 "$private/releases/$active/server/local.php" "$src/server/local.php"
  else
    echo 'Не найдена конфигурация работающего магазина.' >&2
    exit 1
  fi
  if [[ -f "$src/server/backup.php" ]]; then
    "$php" "$src/server/backup.php" "$private/backups"
  fi
  "$php" "$src/server/migrate.php"
  if [[ -d $doc/dogi-builds/$id ]]; then
    [[ $(cat "$doc/dogi-builds/$id/revision.txt") == "$id" ]] || exit 1
  else
    mkdir "$doc/dogi-builds/$id"
  fi
  cp -R "$src/dist/." "$doc/dogi-builds/$id/"
  "$php" -r 'file_put_contents($argv[1],"<?php require ".var_export($argv[2],true).";\n");' "$doc/dogi-builds/$id/api/index.php" "$src/dist/api/index.php"
  printf '%s\n' "$id" > "$doc/dogi-builds/$id/revision.txt"
  find "$doc/dogi-builds/$id" -type d -exec chmod 755 {} +
  find "$doc/dogi-builds/$id" -type f -exec chmod 644 {} +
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
# Leave ACME challenges alone. REG.RU may terminate TLS at a reverse proxy.
RewriteRule ^\\.well-known/ - [L]
RewriteCond %{HTTP_HOST} ^www\\.dogibox\\.shop$ [NC]
RewriteRule ^ https://dogibox.shop%{REQUEST_URI} [R=308,L,NE]
RewriteCond %{HTTPS} !=on
RewriteCond %{SERVER_PORT} !^443$
RewriteCond %{HTTP:X-Forwarded-Proto} !^https$ [NC]
RewriteRule ^ https://dogibox.shop%{REQUEST_URI} [R=308,L,NE]
RewriteRule ^dogi-builds/ - [L]
RewriteRule ^(.*)$ dogi-builds/$id/\$1 [L]
RULES
if [[ -f $private/hosting.htaccess ]]; then cat "$private/hosting.htaccess" >> "$tmp"; fi
chmod 644 "$tmp"
had_rules=false
if [[ -f $rules ]]; then cp "$rules" "$private/before-switch"; had_rules=true; fi
mv -f "$tmp" "$rules"
if ! health "$base"; then
  if $had_rules; then cp "$private/before-switch" "$doc/.dogi-restore" && mv -f "$doc/.dogi-restore" "$rules"; else unlink "$rules"; fi
  echo 'Health check failed; restored original routing.' >&2
  exit 1
fi
if [[ -n $active ]]; then printf '%s\n' "$active" > "$private/previous"; fi
src="$private/releases/$id"
if [[ -f "$src/server/crm/publish.sh" ]]; then
  bash "$src/server/crm/publish.sh" "$php"
fi
echo "https://dogibox.shop — $id"
