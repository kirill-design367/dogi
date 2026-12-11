#!/usr/bin/env bash
set -euo pipefail
umask 022
trap 'echo "Установка остановилась на строке $LINENO. Пароли для диагностики не нужны." >&2' ERR
id=82bd65f8a94c522ebbca80954b4168181e3402c9-1-1
doc="$HOME/www/dogibox.shop"
[[ -d $doc ]] || { echo "Не найдена папка $doc"; exit 1; }
if [[ $(head -n1 "$doc/.htaccess" 2>/dev/null || true) == "# DOGI $id" ]]; then
  echo 'Эта версия уже установлена: https://dogibox.shop'; exit 0
fi
priv="$HOME/.dogi"
mkdir -p "$priv" && chmod 700 "$priv"
pkg="$priv/incoming/$id"
mkdir -p "$pkg"
for php in "${DOGI_PHP_BIN:-php84}" php84 php83 /opt/alt/php84/usr/bin/php /opt/alt/php83/usr/bin/php /opt/php84/bin/php /opt/php83/bin/php php; do
  if "$php" -r 'exit(PHP_VERSION_ID>=80300 && extension_loaded("pdo_mysql") && extension_loaded("sodium") ? 0 : 1);' 2>/dev/null; then break; fi
done
"$php" -r 'if (PHP_VERSION_ID<80300 || !extension_loaded("pdo_mysql") || !extension_loaded("sodium")) {fwrite(STDERR,"Нужен PHP 8.3+ с PDO MySQL и Sodium.\n");exit(1);}'
base=https://raw.githubusercontent.com/kirill-design367/dogi/downloads
cd "$pkg"
curl -fsSL --retry 2 "$base/dogi-host.tgz" -o site.tgz
curl -fsSL --retry 2 "$base/publish-host.sh" -o publish.sh
echo '803bedae42a9385e3677c986268322ef52e042b2dd5a1e26a478274154a73a8a  site.tgz' | sha256sum -c -
echo '15fc918c941b55f010bd3d2691e9bf051389f16ecc4a60e6a1c9f6894d1f0d83  publish.sh' | sha256sum -c -
db="$(id -un)_default"
read -rs -p "Пароль MySQL для $db (ввод скрыт): " pass </dev/tty
printf '\n'
trap 'unset pass; test ! -f "$pkg/db.json" || unlink "$pkg/db.json"' EXIT
printf '%s' "$pass" | "$php" -r 'umask(0077);$n=$argv[1];$p=stream_get_contents(STDIN);try{$db=new PDO("mysql:host=localhost;dbname=".$n,$n,$p);}catch(Throwable){fwrite(STDERR,"Вход в MySQL не удался. Проверьте пароль базы и повторите.\n");exit(1);}file_put_contents("db.json",json_encode(["name"=>$n,"user"=>$n,"password"=>$p],JSON_THROW_ON_ERROR));' "$db"
unset pass
bash publish.sh deploy "$id" "$doc" "$php"
