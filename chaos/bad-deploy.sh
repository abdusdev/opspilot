#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "$#" -ne 1 ]; then
  echo "Usage: chaos/bad-deploy.sh on|off"
  exit 1
fi

case "$1" in
  on)
    PAYMENTS_VERSION=v2 docker compose up -d --no-deps --wait --build payments
    echo "Payments is now on bad deploy (v2)."
    ;;
  off)
    PAYMENTS_VERSION=v1 docker compose up -d --no-deps --wait payments
    echo "Payments is back to normal (v1)."
    ;;
  *)
    echo "Usage: chaos/bad-deploy.sh on|off"
    exit 1
    ;;
esac
