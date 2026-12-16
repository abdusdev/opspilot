#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "$#" -ne 1 ]; then
  echo "Usage: chaos/db-pool.sh on|off"
  exit 1
fi

# A recreated orders container gets only the settings given here, so keep the slow query as it is now.
slow_query=$(docker compose exec -T orders printenv SLOW_QUERY_ENABLED)
export SLOW_QUERY_ENABLED="$slow_query"

case "$1" in
  on)
    # No --wait: with 2 connections under load orders can fail its own health check, which is the fault working.
    DB_POOL_MAX=2 docker compose up -d --no-deps orders
    echo "Database pool is now 2."
    ;;
  off)
    DB_POOL_MAX=20 docker compose up -d --no-deps --wait orders
    echo "Database pool is now 20."
    ;;
  *)
    echo "Usage: chaos/db-pool.sh on|off"
    exit 1
    ;;
esac
