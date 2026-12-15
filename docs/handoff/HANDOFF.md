# OpsPilot handoff: what is built, what is left

Written 2026-12-15 by Claude Code for Person A, to hand the rest of the work to another coding agent
(Antigravity) or to a teammate. It is meant to be read top to bottom once, then used as a checklist.

Everything here was checked against the repository on that day. Where something was **not** checked it says so.

## 1. The project in five lines

OpsPilot is a university AI project (CS351, team of 3). We run a small shop (**ShopLite**), watch it
(Prometheus, Loki, Jaeger), break it on purpose (`chaos/`), and **OpsPilot** finds what broke, explains why
with real evidence, and proposes a fix that runs **only after a person approves**. Then it checks that the
shop is healthy again.

```
ShopLite -> OpenTelemetry -> Prometheus / Loki / Jaeger
                                   ^
ml/detector.py (alarm) -> API -> AI service -> LangGraph:
   Triage -> Investigator -> Root Cause -> Remediation -> [person approves in dashboard] -> Apply + check
   agents use tools through three MCP servers (telemetry, knowledge, actions) and RAG over runbooks
```

Owners in `README.md`: Person A = agents, RAG, MCP servers. Person B = chaos, ML, evals. Person C = ShopLite,
observability, API, dashboard. Several parts below were built by Person A's account for the other two. Say so in
the final report, because instructors may read the commit history.

## 2. Rules that still apply

Read `CLAUDE.md`, `CONTRIBUTING.md`, `contracts/` and the `README.md` of the folder you work in. The important ones:

- **This is a learning project.** The team must understand every line. Simple and readable beats clever.
  Plain functions, type hints, short comments where the "why" is not obvious.
- **Never invent field names, tool names or statuses.** If `contracts/` has no name for something, ask the
  user. Changing `contracts/` needs approval from **all three** members (`CONTRIBUTING.md`).
- Never commit to `main`. One branch per step, `feat/<area>-step-<n>-<name>`. One commit per step, message like
  `feat(agents): add triage agent`. Never commit `.env`, API keys, `.venv/`, `node_modules/` or model files.
- **Do not push or open pull requests unless the user asks.**
- No security, auth, retries, rate limiting or logging frameworks unless asked. They are left out on purpose and
  can be added last (see task 12).
- LLM calls at temperature 0, structured output where JSON is needed. Settings come from `.env`.
- `CLAUDE.md` says "do not touch MCP servers, ML, API or dashboard unless asked". The user **has now asked** for
  all remaining parts, so those folders are in scope.
- Before code: say in 3 to 5 sentences what you will build. After code: explain the important lines in plain
  English and give the exact command and the output to expect.

## 3. Git state (2026-12-15)

Remote `abdusdev` is the team repo `https://github.com/abdusdev/opspilot`. CI is `.github/workflows/ci.yml`
(Python: `ruff check .` from the repository root and `pytest`; Node: for every `package.json`
`npm ci && npm run lint && npm run build && npm test`). **CI passed on `main` at 843e8bd.**

Merged into `main`: shop, observability, chaos scripts, ML scripts (#124, #133, #136), agents up to step 11
(MCP tools, #127), live detector (#138), API and contracts names (#139).

Built, **pushed, not merged, no pull requests yet**. They are stacked, so open and merge them **in this order,
with a normal merge commit** (not squash: squashing stacked branches creates conflicts). A rehearsal of all of
them merging into `main` in this order had no conflicts.

| Order | Branch | What it adds |
| --- | --- | --- |
| 1 | `feat/agents-step-12-no-incident` | a healthy shop ends as `no_incident` instead of inventing a problem |
| 2 | `feat/agents-step-13-safe-proposals` | remediation only proposes fixes that actions-mcp can run |
| 3 | `feat/agents-step-14-runbooks` | four more runbooks (memory leak, redis down, shop db down, sign-in failure) |
| 4 | `feat/evals-runner` | `evals/` runner, scenarios and recorded runs |
| 5 | `feat/agents-step-15-follow-errors` | investigator follows errors down to the service that causes them |
| 6 | `fix/mcp-log-summary` | `search_logs` summary quotes the top three messages |
| 7 | `feat/agents-step-16-ai-service` | `agents/service.py`: web service the API calls; `set_config` proposals carry `key` and `value`; a fix with no safe action ends as `failed` |
| 8 | `feat/agents-step-17-apply-fix` | **apply and check** (see section 4). Check whether it is pushed: `git ls-remote --heads abdusdev feat/agents-step-17-apply-fix` |

The step 12 pull request will also list the step 11 commit, because `main` got that work under a different
commit hash. It is harmless.

Old local branches from earlier sessions (`feat/knowledge-actions-mcp`, `fix/rag-runbook-log-searches`,
`fix/agents-healthy-no-incident`) are superseded by the branches above. Do not merge them without checking.

## 4. What is built (covered)

| Area | State | Where | How it was checked |
| --- | --- | --- | --- |
| ShopLite (web, gateway, orders, payments, shop-db, redis, toxiproxy) | done, merged | `shoplite/`, `docker-compose.yml` | CI, used in all live tests |
| Observability | done, merged | `observability/`, compose services | Prometheus scrapes every 5 s |
| Chaos faults and load | done, merged | `chaos/*.sh`, `chaos/README.md` | used by evals and live tests |
| ML: data, train, evaluate, predict | done, merged | `opspilot-ai/ml/` | classifier 100% on the team's own test set |
| ML: live detector | done, merged, **only prints** | `opspilot-ai/ml/detector.py` | live: bad release found as `bad-deploy` in about 1 min; **false alarm on a healthy shop** (see 6) |
| Dashboard | done, merged, runs on sample data | `dashboard/` | CI. **Never run against the real API** |
| API (NestJS, Postgres) | done, merged | `opspilot-api/` | 7 unit tests; 21 smoke checks against real Postgres with a stand-in AI service |
| telemetry-mcp (8001) | done | `mcp-servers/telemetry_mcp/` | tests; used by the real agents |
| knowledge-mcp (8002) | runbook search done, **past incidents not connected** | `mcp-servers/knowledge_mcp/` | tests |
| actions-mcp (8003) | done; reads approvals from `actions_audit` when `OPSPILOT_DB_URL` is set (step 17) | `mcp-servers/actions_mcp/` | tests (63 pass in `mcp-servers`); real `set_config` run through it; refusal of no/rejected/wrong approval checked and logged |
| RAG | done | `opspilot-ai/rag/`, 10 runbooks after step 14 | retrieval checked; caveat: the `redis-down` runbook ranked above `redis-latency` for two redis-latency queries |
| Agents | done: triage, investigator (real tools), root cause (evidence + runbooks), remediation, approval pause, **apply and check** | `opspilot-ai/agents/` | real Gemini runs, see below |
| AI service | done | `opspilot-ai/agents/service.py` | scripted and real Gemini runs through the API |
| Evals | runner done, **not fully rerun** | `evals/` | see below |

Agent graph (`opspilot-ai/agents/graph.py`):
`triage -> investigator -> root_cause -> (no_incident: end) remediation -> (none: failed, end) approval ->
(rejected: end) apply -> end`.

Statuses are the nine in `contracts/incident_state.json`:
`detected, investigating, awaiting_approval, executing, resolved, fix_ineffective, rejected, no_incident, failed`.

**Apply and check** (`agents/apply.py`, step 17): after approval, call the actions-mcp tool for the proposal
(`restart_container`, `rollback_service` or `set_config`) with the proposal's `idempotency_key`, wait
`VERIFY_WAIT_SECONDS` (default 75: Prometheus scrapes every 5 s and the check asks for 1-minute windows), re-run the
investigator with a prompt that asks only for the last minute, then ask the model for a verdict
(`fixed` true/false). `resolved` or `fix_ineffective`, plus `verification {checked_at, summary}`, goes to the API.
If actions-mcp refuses, the incident ends `failed` with the reason.

How the API and the AI service talk (`contracts/api_endpoints.md`):

- Dashboard -> API (`/api/...`, JWT HS256 signed with `DASHBOARD_API_SECRET`, audience `opspilot-api`):
  list, detail, SSE stream of steps, `POST /api/ask`, approve, reject.
- API -> AI: `POST /investigations {incident_id, question}` and `POST /incidents/:id/decision`.
- AI -> API (`/internal/incidents/...`, no sign-in, listens on 127.0.0.1 only): create, steps, evidence, findings,
  proposal, result.
- Approving writes the approval row into `actions_audit` **in the same SQL statement** as the status change, so
  actions-mcp can never see "executing" without an approval.

### Test results so far

- `pytest` from the repository root: 72 passed (at step 16). `ruff check .` from the root: clean.
  Run ruff from the **root**: import sorting differs when run inside `opspilot-ai/`.
- Real Gemini (`gemini-3.1-flash-lite`), full graph: investigator, no-incident, remediation targets (5/5) pass.
- Evals (`evals/results.md`, run 2026-12-14, before steps 15 and the log fix): 4 of 5 pass. `bad-deploy` fails:
  after the later changes the fix (`rollback_service(payments)`) is right but the explanation does not say that
  release v2 is the cause. `slow-query` passes weakly (the cause is guessed by elimination). Only `bad-deploy`
  was rerun after the later changes; the other four were **not**.
- Step 17: scripted model + real actions-mcp + real Postgres: resolved, fix_ineffective, no_incident, unsafe fix
  and a crash all end in the right status. Real Gemini with a database pool fault: see section 9.

## 5. How to run everything (local, Windows or Linux)

You need Docker, Python 3.11, Node 22 and a `.env` made from `.env.example`. **Ask the user for the `.env` with the
real Gemini key. Never print it, copy it into the repo or commit it.**

1. The OpsPilot database (pgvector). It is not in `docker-compose.yml` yet (task 4):
   ```
   docker run -d --name opspilot-db -e POSTGRES_USER=opspilot -e POSTGRES_PASSWORD=opspilot -e POSTGRES_DB=opspilot -p 5432:5432 pgvector/pgvector:0.8.0-pg16
   ```
   `OPSPILOT_DB_URL=postgresql://opspilot:opspilot@127.0.0.1:5432/opspilot`
2. The shop and monitoring: `docker compose up -d --build` from the root.
3. Python packages: `pip install -r opspilot-ai/requirements.txt -r mcp-servers/requirements.txt`, then
   `python opspilot-ai/rag/ingest.py` to load the runbooks into the database (again after any runbook changes).
4. MCP servers, from `mcp-servers/`, each in its own terminal: `python -m telemetry_mcp` (8001),
   `python -m knowledge_mcp` (8002), `python -m actions_mcp` (8003, set `OPSPILOT_DB_URL` or it refuses all
   changes). They have no sign-in and `actions_mcp` controls Docker, so keep them on `127.0.0.1`.
5. The API, from `opspilot-api/`: `npm ci`, `npm run build`, then `npm start` with `OPSPILOT_DB_URL`,
   `DASHBOARD_API_SECRET` (32 or more characters, the same string the dashboard uses), `AI_URL=http://127.0.0.1:8000`.
   Port 4100. It creates its four tables when it starts (`incidents`, `incident_steps`, `evidence`, `actions_audit`).
6. The AI service, from `opspilot-ai/`: `python -m uvicorn agents.service:app --port 8000`. Env:
   `OPSPILOT_API_URL` (default `http://127.0.0.1:4100`), `TELEMETRY_MCP_URL`, `ACTIONS_MCP_URL`,
   `VERIFY_WAIT_SECONDS`, and the model settings from `.env`.
7. The dashboard: see `dashboard/README.md`. For real data set `DASHBOARD_DATA=api`, `OPSPILOT_API_URL`, and the same
   `DASHBOARD_API_SECRET`.
8. Break the shop: `bash chaos/<fault>.sh on` and `off` (faults: `redis-latency`, `db-pool`, `slow-query`,
   `bad-deploy`; `chaos/reset.sh` puts everything back). Load comes from the `k6` compose service, see
   `chaos/README.md`. Faults only show in metrics while there is traffic.
9. Evals: `python evals/run_evals.py [scenario ...]` from the root (use Git Bash on Windows). A full run takes
   about 25 minutes and uses Gemini quota.
10. Detector: from `opspilot-ai/`: `python -m ml.train` (the `.pkl` models are not in git, they must be trained on
    the machine that will demo), then `python -m ml.detector`.

## 6. What is left (do these in order)

Each task: goal, why, files, done when. Work on **one task at a time**, one branch and commit per task, and stop to
report after each. Branch from the latest step branch, or from `main` once the pull requests above are merged.

### Task 1. Finish step 17 and get all branches merged
- Make sure `feat/agents-step-17-apply-fix` is committed and pushed (ask the user before pushing).
- With the user and teammates: open the pull requests in the order in section 3, merge with merge commits.
- The three `contracts/` additions (in `contracts/api_endpoints.md`, merged in #139) need all three members'
  approval: ask the user to confirm that the other two agreed.
- Done when: `main` contains all branches and CI is green.

### Task 2. Detector -> incident -> agents (the biggest missing link)
- Today the detector only prints `INCIDENT {signal, ml_hint}`. `POST /internal/incidents` only saves a row.
  `POST /investigations` on the AI service only takes a `question`. So **nothing starts the agents for a detected
  incident.**
- Recommended design: the detector posts to `POST /internal/incidents`; the API then calls the AI service's
  `POST /investigations` with `{incident_id, signal, ml_hint}`; `service.py` builds the state from `signal` and
  `ml_hint` when there is no `question` (`triage.py` already accepts either). The detector already reports each
  fault once until the shop is healthy again, so no extra de-duplication is needed to start.
- Files: `opspilot-ai/ml/detector.py`, `opspilot-api/src/ai.ts`, `opspilot-api/src/incidents.service.ts`,
  `opspilot-ai/agents/service.py`, and `contracts/api_endpoints.md` (the new body fields need all three members to
  agree, so write the change in a separate commit and ask the user).
- Done when: with the shop under load, `bash chaos/redis-latency.sh on` makes an incident appear in the API on its
  own, the agents run, and it stops at `awaiting_approval` with a proposal.

### Task 3. Run the whole system with the real dashboard
- Never done. Start everything (section 5), set `DASHBOARD_DATA=api`, and check in a browser: sign-in works, the
  incident list and detail show real data, the live steps stream in order (SSE, reconnect with `Last-Event-ID`),
  Ask works, Approve and Reject work, and the incident ends `resolved` or `fix_ineffective`.
- Fix any mismatch in the API or the dashboard. Do not change contract names; ask first.
- Done when: one incident goes from fault to approval to `resolved` entirely from the dashboard.

### Task 4. One-command start
- Put what can be containerised into `docker-compose.yml`: `opspilot-db` (pgvector image, a volume) and `api`
  (`opspilot-api/Dockerfile` exists, uses `node:22-alpine`; the AI service has no Dockerfile).
- Recommended: keep `actions_mcp` on the host, because it runs `docker compose` against the shop. Provide a
  script (for example `scripts/start-opspilot.ps1` and `.sh`) that starts the host processes (three MCP servers, AI
  service, detector) and prints their addresses.
- Add the new settings to `.env.example` (`AI_URL`, `DASHBOARD_API_SECRET`, `OPSPILOT_API_URL`,
  `TELEMETRY_MCP_URL`, `ACTIONS_MCP_URL`, `VERIFY_WAIT_SECONDS`) and update the root `README.md` and
  `docs/architecture.md`.
- Done when: a teammate with a fresh clone and a `.env` can start the whole system by following the README.

### Task 5. Redis scenario: decide what the fix is
- `contracts/scenarios.md` says redis-latency is fixed by `restart_container(redis)`. The delay is injected by
  **Toxiproxy** in front of Redis, so restarting Redis **probably does not remove it**. Apply and check would then
  correctly report `fix_ineffective`. This was **not verified**.
- First verify: run the redis fault, approve the restart, read the verdict. Then, with the team, either change the
  fault so a restart really fixes it, or change the expected fix and the eval (needs all three members to agree
  because it edits `contracts/scenarios.md`).
- Done when: the redis scenario ends `resolved` in a real run, or the contract says what really happens.

### Task 6. Evals
- Rerun all five scenarios with the current code (`python evals/run_evals.py`) and update `evals/results.md`.
- Improve the scoring in `evals/run_evals.py`: `set_config` must also match the **key and value** (today only
  action and target are compared), and `bad-deploy` should require the cause to mention the release or version.
- Known weak points: `bad-deploy` explanation does not say release v2; `slow-query` is guessed by elimination.
  Fix by improving prompts or tool summaries, not by hard-coding answers.
- Note: the remediation prompt now states the normal values (`DB_POOL_MAX` 20, `SLOW_QUERY_ENABLED` false). A
  correct `20` is therefore not proof that the model reasoned it out. Say so in the report.
- Done when: `evals/results.md` is from a full run with the final code.

### Task 6b. Never call the shop healthy because the tools failed
- Found on 2026-12-15: when every telemetry call failed (see section 7, the `.env` trap), the Root Cause agent
  still answered "Nothing is wrong: latency, errors and logs look normal" from one line of evidence (the service
  list), and the incident ended `no_incident`. In a real outage of the monitoring itself this would hide the problem.
- Fix idea, keep it small: tell the Root Cause prompt that only measurements showing normal latency and error
  rates prove the shop is healthy, and that missing or failed evidence is not proof. Also consider ending the
  incident `failed` with a clear step ("monitoring could not be read") when most tool calls failed.
  `investigator.py` now prints `Tool <name> failed: <reason>` for every failed call.
- Check it with the `no-fault` eval (must still end `no_incident` when the tools work) and with the telemetry
  server stopped (must not end `no_incident`).

### Task 7. knowledge-mcp: past incidents
- `search_past_incidents` answers "not connected". Implement `resolved_incidents` in
  `mcp-servers/knowledge_mcp/runbooks.py` (see the comments in `store.py`): read the `incidents` table for rows
  with `status = 'resolved'` and map them to `PastIncident{incident_id, status, service, component, explanation,
  action, target}` from the `triage`, `root_cause` and `proposal` JSON columns. Keep the search simple (keyword
  match, newest first).
- Optional: let `root_cause.py` use it. Not required by any scenario.
- Done when: after a resolved incident, `search_past_incidents("redis")` returns it. Add a test with a fake store.

### Task 8. Automated tests that CI can run
- CI has no Docker, database, network or Gemini. Add fast tests with fakes for: `agents/service.py` (fake graph
  and fake `httpx`), `agents/apply.py` (`tool_call`, refusal path), `actions_mcp.audit.PostgresAudit` (fake
  connection or skip without a database), and `ml/detector.py` decisions if easy.
- Done when: `pytest` from the root covers them and CI is green.

### Task 9. Small cleanups
- Remove the debug `print` banner in `agents/triage.py` ("Farhan Here is the get_llm()").
- `opspilot-api/README.md` says the AI service is not built: update it.
- `graph.py` has an `example_state` and a terminal approval loop for step 10. Keep it as a demo or remove it;
  decide with the user.
- `service.py` keeps graph state in memory (`MemorySaver`). If the AI service restarts between the proposal and the
  approval, the approved incident ends `failed` with an error step. Acceptable for a demo; a Postgres checkpointer
  would fix it (optional).

### Task 10. Detector quality on the demo machine
- On Person A's PC the detector raised a **false alarm** on a healthy shop (`slow-query`, 53%, anomaly score about
  0.80 healthy or broken), because the PC is slow. The models are not in git. Retrain on the demo machine with the
  shop healthy and under the normal load, check a healthy period raises nothing, then check all four faults.
- Done when: a 10-minute healthy run raises no alarm and each fault is named correctly.

### Task 11. Demo and report
- A demo script (the four scenarios and the healthy case), screenshots, and the final report. Be honest about what
  was built by whom, what was only tested on one machine, and the limits of the evals.

### Task 12. Hardening (only if the user asks, CLAUDE.md leaves it for last)
- Sign-in for `/internal` and the MCP servers, retries, rate limits, real logging.

## 7. Things learned the hard way

- On Windows use `127.0.0.1`, not `localhost` (about 2.6 s per new connection otherwise).
- `psycopg` async mode does not work on Windows' default event loop: use the blocking API in `asyncio.to_thread`.
- Gemini rejects tool schemas with an empty choice in an enum; `investigator.py` removes it.
- Telemetry tools compare "now" with 30 minutes earlier. Asking for a window longer than the fault mixes in old
  data, so the investigator asks for 5 minutes and the check asks for 1 minute.
- `set_config` and `rollback_service` **recreate** the container. `actions_mcp` keeps the other settings, so a second
  fault stays on. Recreating `payments` for a rollback needs the `v1` image to exist locally.
- Tests that call the real `actions_mcp` change the real local shop. Reset with `bash chaos/reset.sh`.
- Ruff: run from the repository root. Git warns "LF will be replaced by CRLF" on Windows: harmless.
- Person A's PC has 8 GB of RAM and a nearly full disk, and Docker Desktop crashed twice during large builds.
  Avoid parallel image builds there. `node:22-alpine` on that PC was corrupt, so building the API image may fail
  there but should work on a healthy machine.
- **The `.env` URL trap.** `.env.example` has `PROMETHEUS_URL=http://prometheus:9090`, `LOKI_URL=http://loki:3100`
  and `JAEGER_URL=http://jaeger:16686`. Those names only resolve **inside Docker's network**. The MCP servers run on
  the host, where they default to `localhost` when the variables are unset. If a host process loads that `.env`
  (for example through `load_dotenv()`, which `agents/llm.py` calls) and then starts or passes its environment to
  the telemetry server, every metrics, logs and traces tool fails with `getaddrinfo failed`. Start the telemetry
  server from a clean environment or set the three URLs to `http://127.0.0.1:<port>` (9090, 3100, 16686).
  Task 4 should add separate host and Docker values to `.env.example`.
- The Triage agent used to invent a service called `checkout` for the question "Why is checkout slow?". The tools
  accept only `gateway`, `orders`, `payments`, so `triage.py` now lists them and says to use `gateway` for
  whole-shop questions. Whether this was needed on its own was not isolated from the `.env` problem above.
- Gemini calls cost quota. Do not loop evals.

## 8. Decisions waiting for the team

1. The three contract additions merged in #139 and any new ones (task 2): approval from all three members.
2. What the Redis scenario's fix really is (task 5).
3. Whether to keep `actions_mcp` on the host (recommended) or find another way to give a container Docker access.
4. Keep the terminal demo in `graph.py` or remove it.

## 9. Real run of apply and check (database pool fault, real Gemini)

Result on 2026-12-15, `gemini-3.1-flash-lite`, load of 15 checkouts a second, `chaos/db-pool.sh on` (pool of 2):

1. A question ("Why is checkout slow right now?") went through the API. Triage chose `gateway`.
2. The investigator collected 7 pieces of evidence, including "orders is using 2 of 2 database connections with 235
   requests waiting" and "Order database error: timeout exceeded when trying to connect".
3. Root cause: the orders database pool is exhausted. Remediation proposed `set_config(orders, DB_POOL_MAX, 20)`;
   the incident stopped at `awaiting_approval`.
4. The approval was sent to the API with a test token. The API saved it in `actions_audit`, the AI service resumed
   the graph, `actions-mcp` read the approval and recreated `orders` with `DB_POOL_MAX=20` (healthy).
5. After the 75 s wait the check found no waiting requests and much lower latency, and the incident ended
   **`resolved`** with a `verification` summary.

What this does **not** prove: only this one scenario was run for the apply step. The Redis scenario was not run (see
Task 5), nor `slow-query` or `bad-deploy`. The approval came from a script, not from the real dashboard (Task 3).
The model that judges the result is the same model that investigated, so the verdict is a model opinion on the
metrics, not an independent measurement.

It took four attempts. The first three failed for reasons in my test setup, not in the product (the Docker-internal
`.env` URLs, section 7), which is how Task 6b was found.
