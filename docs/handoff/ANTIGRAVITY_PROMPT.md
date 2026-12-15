# Prompt for Antigravity

Paste everything inside the box into Antigravity's first message, with the repository folder open.
Before you paste: check out the branch named below, and make sure `docs/handoff/HANDOFF.md` exists in the folder.

```text
You are continuing a university project called OpsPilot (CS351, a team of 3). I am Person A. A different coding
agent (Claude Code) built most of it and wrote a handoff. You will finish the rest.

READ FIRST, in this order, before changing anything:
1. docs/handoff/HANDOFF.md  (what is built, what is left, how to run everything, gotchas). This is your plan.
2. CLAUDE.md and CONTRIBUTING.md  (the project rules).
3. README.md, then every file in contracts/ (incident_state.json, mcp_tools.md, scenarios.md, api_endpoints.md).
4. The README.md of each folder you work in (opspilot-ai/, mcp-servers/, opspilot-api/, dashboard/, chaos/, evals/).

WHAT THE PROJECT IS
We run a small shop (ShopLite), watch it (Prometheus, Loki, Jaeger), break it on purpose (chaos/), and OpsPilot
finds what broke, explains why with real evidence, and proposes a fix that runs ONLY after a person approves in the
dashboard. Then it checks the shop is healthy again. Pieces: opspilot-ai (LangGraph agents, RAG, anomaly
detector, a FastAPI service), mcp-servers (three MCP tool servers), opspilot-api (NestJS + Postgres),
dashboard (Next.js), chaos, evals.

STATE OF THE REPO
- Work on branch feat/agents-step-17-apply-fix (it contains everything built so far, on top of the merged main).
  If it is not on the remote yet, ask me before doing anything about it.
- Most of the system is built and tested. What is NOT done is listed as Tasks 1 to 12 in section 6 of
  docs/handoff/HANDOFF.md, in priority order. The biggest missing link is Task 2: nothing starts the agents when
  the detector raises an alarm.

HOW YOU MUST WORK (this is a learning project: the team must understand every line)
- Do ONE task at a time, in the order of the handoff. Do not build ahead and do not add extras.
- Before writing code, explain in 3 to 5 sentences what you will build and why. After writing code, explain the
  important lines in plain English. Give me the exact command to run and the output to expect. Then stop and wait.
- Simple and readable beats clever. Plain functions, type hints, short comments only where the "why" is not obvious.
  Python 3.11. Keep files small (about 80 lines where you can).
- NEVER invent field names, tool names, endpoint names or statuses. Use only what is in contracts/. If something is
  missing, STOP and ask me. Changes to contracts/ need approval from all three team members, so put them in their
  own commit and tell me clearly.
- Do not add security, auth, retries, rate limiting or logging frameworks unless I ask (Task 12 is only for later).
- Keep every LLM call at temperature 0. Use structured output where an agent must return JSON.
- Read all settings (API keys, model names, database URLs) from .env. Never hard-code a secret. Never print, copy
  or commit .env, API keys, .venv/, node_modules/ or model files. If you need the real Gemini key, ask me to put
  it in .env myself.
- Git: never commit to main. One branch per task, named feat/<area>-step-<n>-<short-name>. One commit per task,
  message like "feat(agents): add triage agent". DO NOT push and DO NOT open pull requests unless I tell you to.
- Run ruff from the repository ROOT ("ruff check ."), then pytest from the root, before every commit. For the API:
  npm run lint, npm run build, npm test inside opspilot-api. CI runs exactly these, with no Docker, no database, no
  network and no Gemini, so new automated tests must use fakes.
- Be careful with things that change my machine: tests that call actions-mcp recreate real ShopLite containers,
  and docker builds are heavy. My PC has 8 GB RAM and little free disk. Ask before large builds. Use 127.0.0.1,
  not localhost, on Windows. Stop only the processes you started, by their process id.
- Be honest. If a test fails, show the output. If you did not run or verify something, say so. Do not claim a step
  works until you have run it.

START NOW
Do Task 1 of the handoff (finish step 17 and prepare the merge of all branches), but ONLY the parts that need no
decision from me, and report. Then wait for my go-ahead and continue with Task 2 (detector -> incident -> agents).
For Task 2, first show me your design in 5 to 10 lines, including exactly which contract fields would change, and
wait for my approval before writing code.

When you finish each task, end with: what you changed (files), what you ran and the result, what is still
unverified, and the one question or decision you need from me.
```

## If Antigravity asks where things are

- The Gemini key lives in the `.env` that Person A keeps outside the repository. Ask Person A; never search for it.
- The OpsPilot database is the `opspilot-db` container (see section 5 of `HANDOFF.md`).
- The team repository is `https://github.com/abdusdev/opspilot`.
