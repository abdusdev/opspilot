# Redis latency / timeout

## Symptoms

Checkout is slow and then fails. Only `payments` uses Redis (it records each charge there), and `orders`
and `gateway` wait on `payments` during checkout. `get_latency` shows p95 rising sharply for these
services, even though their own code did not change. Error rates rise too: `payments` gives up on a
Redis call after 3 seconds (`REDIS_TIMEOUT_MS`) and the charge fails.

## How to check

1. Run `get_redis_latency(minutes)`. If Redis p95 is far above its baseline (normal is a few
   milliseconds; a problem looks like seconds), Redis is the bottleneck.
2. Run `get_latency(service, minutes)` for `payments`, which calls Redis, and for `orders` and
   `gateway`, which wait on it. Confirm their slowdown started at the same minute Redis latency rose.
3. Run `search_logs(payments, "error", "Redis", minutes)` to confirm `payments` logs
   `Redis timeout after ... ms while charging order ...`, not database errors. The search is
   case-sensitive, so keep the capital R.

## Fix

Restart the Redis container: `restart_container(redis)`. This clears the stuck/slow connection and lets
clients reconnect with a fresh connection pool. After restarting, re-run `get_redis_latency` and confirm
p95 has returned to baseline, then check that dependent services' latency has also recovered.
