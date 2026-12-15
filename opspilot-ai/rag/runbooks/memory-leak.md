# Memory leak

## Symptoms

One service becomes slower over hours, not minutes. Its memory use keeps growing and never falls, even
when traffic is low. Eventually the container is killed and restarted, which causes a short burst of
errors, after which the slow growth starts again.

## How to check

1. Compare `get_latency(service, minutes)` now with 30 minutes ago. A leak shows a slow climb, not a
   sudden jump.
2. Run `search_logs(service, "error", "memory", minutes)` for out-of-memory messages.
3. Check the container status for a recent unexpected restart.

## Fix

Restarting the service with `restart_container(service)` frees the memory for a while, but does not
remove the leak. The code that keeps the memory has to be fixed by a developer.
