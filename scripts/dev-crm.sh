#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Local, isolated HTTP listener sharing the store's sandbox DB.
docker run --rm --name dogi-local-crm --network dogi-dev --env-file .local/api.env \
    -v "$PWD/server:/app/server:ro" -v "$PWD/database:/app/database:ro" -v "$PWD/crm-dist:/app/crm-dist:ro" \
    -p 127.0.0.1:8091:8091 dogi-dev-php php -S 0.0.0.0:8091 -t crm-dist server/crm/local.php
