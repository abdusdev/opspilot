# Database connection pool exhaustion

## Symptoms

One service (commonly `orders`) starts timing out or queuing requests while other services stay
healthy. `get_latency(orders, minutes)` shows rising p95, and `get_error_rate(orders, minutes)` may
show timeout-related errors. The service itself has no bad deploy and no slow query pattern — it is
simply waiting for a free database connection.

## How to check

1. Run `get_db_pool(orders)`. If connections in use is at or very near the max, and there are
   waiting requests queued, the pool is exhausted.
2. Confirm the max looks too small for the traffic (e.g. `DB_POOL_MAX` of 2) compared to other
   healthy services' pool sizes.
3. Run `search_logs(orders, "warn", "pool", minutes)` to confirm `orders` logs
   `Database pool exhausted: ... requests waiting, ... connections in use`, which supports the pool
   diagnosis over a slow query or bad deploy.

## Fix

Increase the pool size with `set_config(orders, DB_POOL_MAX, 20)`. This raises the limit so more
requests can hold a connection at once instead of queuing. After applying, re-run `get_db_pool(orders)`
and confirm waiting requests drop to zero and `get_latency(orders, minutes)` returns to baseline.
