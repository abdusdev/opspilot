# Redis latency / timeout

## Symptoms

Requests across multiple services slow down at the same time, especially anything that reads session
data or cached product/cart info. `get_latency` shows p95 rising sharply for services that depend on
Redis, even though their own code did not change. Users report pages hanging for seconds before loading.
Error rates may stay normal at first — this looks like a pure slowness problem, not a crash.

## How to check

1. Run `get_redis_latency(minutes)`. If Redis p95 is far above its baseline (normal is a few
   milliseconds; a problem looks like seconds), Redis is the bottleneck.
2. Run `get_latency(service, minutes)` for the services that call Redis (gateway, orders, cart) and
   confirm their slowdown started at the same minute Redis latency rose.
3. Use `search_logs(service, "warn", "redis", minutes)` to confirm the app logs show Redis call
   timeouts or slow Redis calls, not database or network errors.

## Fix

Restart the Redis container: `restart_container(redis)`. This clears the stuck/slow connection and lets
clients reconnect with a fresh connection pool. After restarting, re-run `get_redis_latency` and confirm
p95 has returned to baseline, then check that dependent services' latency has also recovered.
