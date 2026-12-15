# Evaluation

Breaks the shop one way at a time, lets the agents investigate, and scores their answers. Metrics and
baselines are in the project guide. Owner: Person B.

| File | What it is |
| --- | --- |
| `scenarios.yaml` | The 4 faults and the healthy run, with the right answers |
| `run_evals.py` | Runs them and writes `results.md` |
| `results.md` | Scores of the last run |
| `recorded/` | What the agents saw and answered in the last run, to find out why a case failed |

## Run

You need the shop running (`docker compose up -d`), telemetry-mcp on port 8001, the runbooks ingested
(`python -m rag.ingest` in `opspilot-ai/`) and `.env` with the model settings. From the repository root
(on Windows use Git Bash):

```bash
python evals/run_evals.py                # all 5 cases, about 50 minutes
python evals/run_evals.py bad-deploy     # one case, about 10 minutes
```

The script starts the k6 load test, switches each fault on and off, and leaves the shop with no fault and
the load-test sign-in off. It never approves a fix.

## Reading the scores

- **Cause right:** every word listed in `scenarios.yaml` appears in the root cause. This is a rough check,
  so read `recorded/` before trusting a pass.
- **Fix right:** the action and target match `contracts/scenarios.md`. Which setting `set_config` changes
  is not checked, because the proposal has no field for it yet.
- The default load is 15 checkouts a second (`LOAD_RATE`), because a laptop gets slow near 20.

The CI tool outputs planned for `recorded/` are not built yet.
