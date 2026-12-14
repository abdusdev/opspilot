# Eval results

Model: gemini-3.1-flash-lite. Load: 15 checkouts a second. Run: 2026-12-14 21:31.

| Scenario | Cause right | Fix right | Time | Answer |
| --- | --- | --- | --- | --- |
| no-fault | True | True | 51 s | no_incident |
| slow-query | True | True | 178 s | orders -> set_config(orders) |
| db-pool | True | True | 69 s | orders database -> set_config(orders) |
| bad-deploy | False | False | 132 s | orders -> set_config(orders) |
| redis-latency | True | True | 41 s | Redis -> restart_container(redis) |

Rerun of `bad-deploy` alone, after the investigator was told to check the services a failing one calls:
cause **False** (it blamed Redis, without having checked it), fix **True** (`rollback_service(payments)`).
The table above is the run before that change; the other 4 cases were not rerun.

Second rerun, after `search_logs` also quotes the error reason in its summary: the explanation now names
payments and its unreadable card processor responses, and the fix is **True**. Cause is still scored
**False**, because the explanation does not say that release v2 is the reason.
