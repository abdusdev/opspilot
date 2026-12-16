#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "$#" -ne 1 ]; then
  echo "Usage: chaos/redis-latency.sh on|off"
  exit 1
fi

case "$1" in
  on)
    docker compose exec -T redis redis-cli client pause 3600000 WRITE >/dev/null
    echo "Redis pause is on (writes paused)."
    ;;
  off)
    docker compose exec -T redis redis-cli client unpause >/dev/null || true
    echo "Redis pause is off."
    ;;
  *)
    echo "Usage: chaos/redis-latency.sh on|off"
    exit 1
    ;;
esac
