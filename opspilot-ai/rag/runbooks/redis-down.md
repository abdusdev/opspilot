# Redis is down

## Symptoms

Redis cannot be reached at all. `payments` logs `Redis connection error` or `Redis error while charging`,
and Redis commands fail quickly, so latency does not climb towards the timeout. All charges fail, not
just some of them, because `payments` cannot record them without Redis.

## How to check

1. Run `search_logs(payments, "warn", "Redis connection error", minutes)`. Repeated connection errors
   mean `payments` cannot reach Redis at all.
2. Run `get_redis_latency(minutes)`. Many failed commands with low latency point to a stopped Redis,
   not a slow one.
3. Run `get_error_rate(payments, minutes)` to confirm charges are failing.

## Fix

Restart the Redis container: `restart_container(redis)`. Then run `get_error_rate(payments, minutes)`
again and confirm that charges succeed.
