#!/usr/bin/env bash
set -euo pipefail
private="$HOME/.dogi"
php=$1
src=$(cd "$(dirname "$0")/../.." && pwd -P)
crm="$HOME/www/crm.dogibox.shop"
umask 022
mkdir -p "$crm/assets"
if [[ -s "$crm/index.php" ]] && ! grep -Fqx '<?php // DOGI CRM' "$crm/index.php"; then
  echo 'Unmanaged index.php in CRM root. Existing file preserved.' >&2
  exit 1
fi
"$php" "$src/server/crm/bootstrap.php" "$private/crm-start.txt"
cp -R "$src/crm-dist/assets/." "$crm/assets/"
cp "$src/crm-dist/"{icon.png,manifest.webmanifest} "$crm/"
chmod 755 "$crm" "$crm/assets"
chmod 644 "$crm"/{icon.png,manifest.webmanifest} "$crm"/assets/*
if [[ ! -e "$crm/.htaccess" ]]; then
  cat > "$crm/.htaccess" <<'RULES'
# DOGI CRM
Options -Indexes
DirectoryIndex index.php
<IfModule mod_headers.c>
  Header always set X-Robots-Tag "noindex, nofollow, noarchive"
</IfModule>
RULES
fi
tmp=$(mktemp "$crm/.crm.XXXXXX")
"$php" -r 'exit(file_put_contents($argv[1],"<?php // DOGI CRM\nconst DOGI_PRIVATE = ".var_export($argv[3],true).";\nrequire ".var_export($argv[2],true).";\n") ? 0 : 1);' "$tmp" "$src/server/crm/index.php" "$private"
chmod 644 "$tmp"
mv -f "$tmp" "$crm/index.php"

umask 077
printf 'exec %q %q %q\n' "$php" "$src/server/backup.php" "$private/backups" > "$private/backup.sh.new"
mv -f "$private/backup.sh.new" "$private/backup.sh"
printf 'exec %q %q\n' "$php" "$src/server/crm/sync.php" > "$private/social.sh.new"
mv -f "$private/social.sh.new" "$private/social.sh"
backup='15 3 * * * /bin/bash "$HOME/.dogi/backup.sh" >> "$HOME/.dogi/backup.log" 2>&1'
social='*/5 * * * * /bin/bash "$HOME/.dogi/social.sh" >/dev/null 2>&1'
if command -v crontab >/dev/null; then
  if LC_ALL=C crontab -l > "$private/cron.list" 2>"$private/cron.error" || grep -qi 'no crontab' "$private/cron.error"; then
    changed=0
    for line in "$backup" "$social"; do
      if ! grep -Fxq "$line" "$private/cron.list"; then
        printf '\n%s\n' "$line" >> "$private/cron.list"
        changed=1
      fi
    done
    if [[ $changed == 0 ]] || crontab "$private/cron.list"; then
      touch "$private/backup.scheduled"
      echo 'DOGI backup and ChatPlace schedules installed'
      exit 0
    fi
  fi
fi
echo "Schedule manually: $backup and $social" >&2
