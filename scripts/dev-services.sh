#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
mkdir -p .local
if [[ ! -s .local/db.env ]]; then
  pass=$(openssl rand -hex 32)
  printf 'MYSQL_DATABASE=dogi\nMYSQL_USER=dogi\nMYSQL_PASSWORD=%s\nMYSQL_RANDOM_ROOT_PASSWORD=yes\n' "$pass" > .local/db.env
fi
if [[ ! -s .local/api.env ]]; then
  pass=$(sed -n 's/^MYSQL_PASSWORD=//p' .local/db.env)
  printf 'DOGI_MODE=sandbox\nDOGI_DSN=mysql:host=dogi-dev-db;dbname=dogi;charset=utf8mb4\nDOGI_DB_USER=dogi\nDOGI_DB_PASSWORD=%s\nDOGI_APP_KEY=%s\nDOGI_WEBHOOK_SECRET=%s\n' "$pass" "$(openssl rand -base64 32)" "$(openssl rand -hex 32)" > .local/api.env
fi
engine=(docker)
if [[ -S /var/run/docker.sock ]]; then engine+=(--host=unix:///var/run/docker.sock); fi
"${engine[@]}" network inspect dogi-dev >/dev/null 2>&1 || "${engine[@]}" network create dogi-dev
if "${engine[@]}" container inspect dogi-dev-db >/dev/null 2>&1; then
  "${engine[@]}" start dogi-dev-db >/dev/null
else
  "${engine[@]}" run -d --name dogi-dev-db --network dogi-dev --env-file .local/db.env -v dogi-dev-data:/var/lib/mysql mysql:8.4 >/dev/null
fi
"${engine[@]}" build -q -t dogi-dev-php -f scripts/dev.Dockerfile scripts
if "${engine[@]}" container inspect dogi-dev-api >/dev/null 2>&1; then
  "${engine[@]}" start dogi-dev-api >/dev/null
else
  "${engine[@]}" run -d --name dogi-dev-api --network dogi-dev --env-file .local/api.env -p 127.0.0.1:8090:8090 -v "$PWD/public:/app/public:ro" -v "$PWD/server:/app/server:ro" -v "$PWD/database:/app/database:ro" dogi-dev-php >/dev/null
fi
for attempt in {1..60}; do
  if "${engine[@]}" exec dogi-dev-api php -r 'require "/app/server/core.php"; try {db();} catch(Throwable){exit(1);}' >/dev/null 2>&1; then break; fi
  sleep 1
done
"${engine[@]}" exec dogi-dev-api php server/migrate.php
curl -fsS 'http://127.0.0.1:8090/api/index.php?r=products' | node -e "let s='';process.stdin.on('data',b=>s+=b).on('end',()=>{if(JSON.parse(s).length!==3)process.exit(1); console.log('Каталог API: три бокса')})"
