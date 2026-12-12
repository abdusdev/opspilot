#!/usr/bin/env bash
# Removes every fault. Safe to run when nothing is broken.
set -euo pipefail
cd "$(dirname "$0")/.."

bash chaos/redis-latency.sh off
bash chaos/bad-deploy.sh off

# Both orders switches in one command. It does not read the old values, so it also works when
# orders is not running.
DB_POOL_MAX=20 SLOW_QUERY_ENABLED=false docker compose up -d --no-deps --wait orders
echo "Every fault is off."
