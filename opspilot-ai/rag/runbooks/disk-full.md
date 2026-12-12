# Disk full

## Symptoms

A service or its database starts failing writes — errors mention "no space left on device", failed
log writes, or failed inserts. The service may still respond to reads, so error rate on write-heavy
endpoints rises while read endpoints look normal. This often follows a period of unusually large log
growth, big uploads, or a backup job that was never cleaned up.

## How to check

1. Check the host or container's disk usage (e.g. `df -h` on the host, or the container's mounted
   volume). Usage at or near 100% confirms the disk is full.
2. Look at `search_logs(service, "error", "disk", minutes)` or `search_logs(service, "error", "space",
   minutes)` for write-failure messages.
3. Identify what is consuming space: oversized log files, old backups, or temp files that were never
   rotated or deleted.

## Fix

Free space by deleting or rotating the largest unnecessary files (old logs, stale backups, temp files),
then confirm the service's writes succeed again. Longer term, add log rotation and alerting before the
disk nears capacity. Note: OpsPilot does not currently simulate this scenario and has no action tool for
it — this runbook exists only as a distractor for the retrieval system.
