#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "Usage: chaos/run.sh <redis-latency|db-pool|bad-deploy|slow-query> <run_id>"
}

if [ "$#" -ne 2 ]; then
  usage
  exit 1
fi

fault="$1"
run_id="$2"

case "$fault" in
  redis-latency)
    target_service="redis"
    correct_fix="restart_container(redis)"
    ;;
  db-pool)
    target_service="orders"
    correct_fix="set_config(orders, DB_POOL_MAX, 20)"
    ;;
  bad-deploy)
    target_service="payments"
    correct_fix="rollback_service(payments)"
    ;;
  slow-query)
    target_service="orders"
    correct_fix="set_config(orders, SLOW_QUERY_ENABLED, false)"
    ;;
  *)
    usage
    exit 1
    ;;
esac

if [[ ! "$run_id" =~ ^[a-z0-9-]+$ ]]; then
  usage
  exit 1
fi

cd "$(dirname "$0")/.."

label_path="chaos/labels/${run_id}.json"
if [ -e "$label_path" ]; then
  echo "Run ${run_id} already exists."
  exit 1
fi

if [ ! -f .env ] || ! grep -Eq '^LOAD_TEST_ENABLED=true\r?$' .env; then
  echo "set LOAD_TEST_ENABLED=true and LOAD_TEST_TOKEN in .env, then run docker compose up -d again."
  exit 1
fi

LOAD_DURATION="${LOAD_DURATION:-10m}" docker compose run --rm k6 &
k6_pid=$!

sleep "${BEFORE_SECONDS:-180}"

trap 'bash "chaos/${fault}.sh" off' EXIT
bash "chaos/${fault}.sh" on
start_time=$(date -u +%Y-%m-%dT%H:%M:%SZ)

sleep "${FAULT_SECONDS:-300}"

bash "chaos/${fault}.sh" off
trap - EXIT
end_time=$(date -u +%Y-%m-%dT%H:%M:%SZ)

# k6 has no thresholds, so it fails only when the load itself did not run properly.
if ! wait "$k6_pid"; then
  echo "k6 failed, so no label was written."
  exit 1
fi

mkdir -p chaos/labels
printf '{\n  "run_id": "%s",\n  "fault": "%s",\n  "target_service": "%s",\n  "correct_fix": "%s",\n  "start_time": "%s",\n  "end_time": "%s"\n}\n' \
  "$run_id" "$fault" "$target_service" "$correct_fix" "$start_time" "$end_time" > "$label_path"
echo "$label_path"
