# Eval results

Model: gemini-3.1-flash-lite. Load: 15 checkouts a second. Run: 2026-12-14 21:31.

| Scenario | Cause right | Fix right | Time | Answer |
| --- | --- | --- | --- | --- |
| no-fault | True | True | 51 s | no_incident |
| slow-query | True | True | 178 s | orders -> set_config(orders) |
| db-pool | True | True | 69 s | orders database -> set_config(orders) |
| bad-deploy | False | False | 132 s | orders -> set_config(orders) |
| redis-latency | True | True | 41 s | Redis -> restart_container(redis) |
