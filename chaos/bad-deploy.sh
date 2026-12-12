#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "$#" -ne 1 ]; then
  echo "Usage: chaos/bad-deploy.sh on|off"
  exit 1
fi

# payments' health check pings Redis, so while the Redis delay is on it never turns healthy: don't wait then.
wait_flag="--wait"
if curl -sf http://127.0.0.1:8474/proxies/redis/toxics/redis-latency >/dev/null; then
  wait_flag=""
fi

case "$1" in
  on)
    PAYMENTS_VERSION=v2 docker compose up -d --no-deps $wait_flag --build payments
    echo "Payments is now on bad deploy (v2)."
    ;;
  off)
    PAYMENTS_VERSION=v1 docker compose up -d --no-deps $wait_flag payments
    echo "Payments is back to normal (v1)."
    ;;
  *)
    echo "Usage: chaos/bad-deploy.sh on|off"
    exit 1
    ;;
esac
