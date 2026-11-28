# Slow database query

## Symptoms

A service (commonly `orders`) gets slower under normal traffic without any errors or deploys. Latency
climbs steadily rather than spiking suddenly, and the database connection pool may look busy simply
because queries are taking longer to finish and release their connection. Users notice pages related to
that service taking much longer to respond, but nothing crashes.

## How to check

1. Run `get_latency(orders, minutes)` to confirm p95 is elevated and note when it started rising.
2. Run `get_slow_traces(orders, limit)` and look at the slowest span per trace. If the slowest span is
   consistently a database query (not Redis, not an external call), the query is the bottleneck.
3. Run `get_db_pool(orders)` — connections may be busy but not necessarily at max, which distinguishes
   this from pure pool exhaustion: the pool is being held longer per request, not overfilled by volume.

## Fix

Disable the slow-query path with `set_config(orders, SLOW_QUERY_ENABLED, false)`. This turns off the
flag causing the expensive query behavior. After applying, re-run `get_slow_traces(orders, limit)` and
`get_latency(orders, minutes)` to confirm query times and overall latency have returned to baseline.
