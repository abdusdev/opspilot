#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -ne 1 ]; then
  echo "Usage: chaos/redis-latency.sh on|off"
  exit 1
fi

case "$1" in
  on)
    curl -s -X DELETE http://127.0.0.1:8474/proxies/redis/toxics/redis-latency >/dev/null || true
    curl -sf -X POST http://127.0.0.1:8474/proxies/redis/toxics \
      -H 'Content-Type: application/json' \
      -d '{"name":"redis-latency","type":"latency","stream":"downstream","attributes":{"latency":5000,"jitter":0}}' >/dev/null
    echo "Redis delay is on (5000 ms)."
    ;;
  off)
    curl -s -X DELETE http://127.0.0.1:8474/proxies/redis/toxics/redis-latency >/dev/null || true
    echo "Redis delay is off."
    ;;
  *)
    echo "Usage: chaos/redis-latency.sh on|off"
    exit 1
    ;;
esac
