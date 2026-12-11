#!/usr/bin/env bash
# Run in the REG.RU hosting account. Only verified Actions builds are switched live.
set -euo pipefail
umask 077
private="$HOME/.dogi"
doc="$HOME/www/dogibox.shop"
repo="https://github.com/kirill-design367/dogi"
raw="https://raw.githubusercontent.com/kirill-design367/dogi"
pattern='^[0-9a-f]{40}-[0-9]+-[0-9]+$'
get() { curl --proto '=https' --tlsv1.2 -fsSL --retry 2 --connect-timeout 8 --max-time 90 "$@"; }
current() {
  local comment tag version
  read -r comment tag version < "$doc/.htaccess"
  [[ $comment == '#' && $tag == DOGI && $version =~ $pattern ]] || return 1
  printf '%s\n' "$version"
}
[[ -d "$private" && -d "$doc" ]] || { echo 'Сначала установите магазин DOGI.' >&2; exit 1; }
exec 8>"$private/receive.lock"
flock -w 15 8
install_schedule=false
if [[ ${1:-} == install ]]; then
  install_schedule=true
  php=""
  for candidate in "${DOGI_PHP_BIN:-php84}" /opt/alt/php84/usr/bin/php /opt/alt/php83/usr/bin/php /opt/php84/bin/php php84 php83 php; do
    if "$candidate" -r 'exit(PHP_VERSION_ID>=80300 && extension_loaded("pdo_mysql") && extension_loaded("sodium") ? 0 : 1);' 2>/dev/null; then
      php=$(command -v "$candidate")
      if [[ $php == /* && -x $php ]]; then break; fi
    fi
  done
  [[ $php == /* && -x $php ]] || { echo 'Укажите путь к рабочему PHP 8.4 в DOGI_PHP_BIN.' >&2; exit 1; }
  printf '%s\n' "$php" > "$private/receiver-php"
  install -m 700 "$0" "$private/receive-release.sh.new"
  mv "$private/receive-release.sh.new" "$private/receive-release.sh"
else
  php=$(cat "$private/receiver-php")
fi
tmp=$(mktemp -d "$private/receive.XXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
get "$repo/releases/latest/download/dogi-release.txt" -o "$tmp/manifest"
read -r operation id digest extra < "$tmp/manifest"
[[ $id =~ $pattern && -z ${extra:-} ]]
[[ $operation == deploy && $digest =~ ^[a-f0-9]{64}$ || $operation == rollback && $digest == - ]]
if [[ $(cat "$private/received" 2>/dev/null || true) != "$id" ]]; then
  active=$(current) || { echo 'Не найден активный выпуск DOGI.' >&2; exit 1; }
  get "$raw/${id%%-*}/scripts/publish.sh" -o "$tmp/publish.sh"
  if [[ $operation == deploy && $active != "$id" ]]; then
    pkg="$private/incoming/$id"
    mkdir -p "$pkg"
    get "$repo/releases/download/dogi-$id/site.tgz" -o "$tmp/site.tgz"
    (cd "$tmp" && printf '%s  site.tgz\n' "$digest" | sha256sum -c -)
    mv "$tmp/site.tgz" "$pkg/site.tgz"
    # The live web server must be able to traverse newly created public directories.
    (umask 022; bash "$tmp/publish.sh" deploy "$id" "$doc" "$php")
  elif [[ $operation == rollback ]]; then
    target="$private/rollback-$id"
    if [[ ! -s $target ]]; then cp "$private/previous" "$tmp/target"; mv "$tmp/target" "$target"; fi
    if [[ $active != "$(cat "$target")" ]]; then
      [[ $(cat "$private/previous") == "$(cat "$target")" ]]
      (umask 022; bash "$tmp/publish.sh" rollback "$id" "$doc" "$php")
    fi
  fi
  printf '%s\n' "$id" > "$tmp/received"
  mv "$tmp/received" "$private/received"
fi
if $install_schedule; then
  # Preserve every existing task. A hosting panel may manage cron separately.
  line='* * * * * /bin/bash "$HOME/.dogi/receive-release.sh" >> "$HOME/.dogi/receive.log" 2>&1'
  if command -v crontab >/dev/null; then
    if LC_ALL=C crontab -l > "$tmp/cron" 2>"$tmp/cron-error" || grep -qi 'no crontab' "$tmp/cron-error"; then
      if grep -Fxq "$line" "$tmp/cron" || { printf '\n%s\n' "$line" >> "$tmp/cron" && crontab "$tmp/cron"; }; then
        echo 'Готово. dogibox.shop проверяет новые сборки GitHub Actions каждую минуту.'
        exit 0
      fi
    fi
  fi
  echo 'Сайт обновлён. В ISPmanager → Планировщик CRON добавьте ежеминутную команду:'
  echo "/bin/bash $private/receive-release.sh"
fi
