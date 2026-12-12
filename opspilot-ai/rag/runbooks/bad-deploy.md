# Bad deployment

## Symptoms

A service's error rate jumps right after a new image or version goes out, while its latency may look
normal. `get_error_rate(payments, minutes)` shows the error rate rising sharply at a specific minute,
with a cluster of 5xx or unexpected status codes. Other services calling the bad one start seeing
failures too, but their own code and config are unchanged.

## How to check

1. Run `get_error_rate(service, minutes)` and note the minute the error rate started climbing and the
   top status codes. A sudden step-change (not a gradual rise) points to a deploy, not a resource issue.
2. Run `search_logs(service, "error", "", minutes)` and look for stack traces or error messages that
   are new or different from normal baseline errors — a sign of new, broken code rather than load.
3. Rule out database and Redis causes with `get_db_pool(service)` and `get_redis_latency(minutes)` —
   if those are healthy, the problem is in the service's own code.

## Fix

Roll back to the previous version: `rollback_service(payments)`. This reverts the service to the last
known-good image. After rollback, re-run `get_error_rate(payments, minutes)` and confirm the error rate
has dropped back to baseline within a few minutes.
