#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "$#" -ne 1 ]; then
  echo "Usage: chaos/slow-query.sh on|off"
  exit 1
fi

# A recreated orders container gets only the settings given here, so keep the pool size as it is now.
db_pool_max=$(docker compose exec -T orders printenv DB_POOL_MAX)
export DB_POOL_MAX="$db_pool_max"

case "$1" in
  on)
    SLOW_QUERY_ENABLED=true docker compose up -d --no-deps --wait orders
    echo "Slow query is now enabled."
    ;;
  off)
    SLOW_QUERY_ENABLED=false docker compose up -d --no-deps --wait orders
    echo "Slow query is now disabled."
    ;;
  *)
    echo "Usage: chaos/slow-query.sh on|off"
    exit 1
    ;;
esac
