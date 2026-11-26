# CLAUDE.md

Instructions for Claude Code in the OpsPilot repository. Read this whole file before doing anything.

## What this project is

OpsPilot is a university AI project (CS351, team of 3). We build a small online shop (**ShopLite**), monitor it,
break it on purpose, and **OpsPilot** finds what broke, explains why with real evidence, and proposes a fix that
runs only after a human approves.

**This is a learning project.** The team must understand every line of code. Simple and readable always beats
clever, complete or "production-ready".

## Read these first (every new session)

1. `README.md`: what lives in each folder and who owns it
2. `CONTRIBUTING.md`: branch, commit and pull request rules
3. `contracts/README.md` and every file in `contracts/`: the shared names and shapes we must follow
   - `incident_state.json`: the agent state shape
   - `mcp_tools.md`: tool names, inputs and outputs
   - `scenarios.md`: the 4 failure scenarios and correct answers
   - `api_endpoints.md`: API endpoints
4. The `README.md` inside the folder you are asked to work in

Never invent new field names, tool names or statuses. If something is missing from `contracts/`, ask me first.

## Architecture in short

```
ShopLite services -> OpenTelemetry -> Prometheus / Loki / Jaeger
                                         ^
OpsPilot AI:  anomaly detection -> LangGraph agents (Triage -> Investigator -> Root Cause -> Remediation)
                                   agents use tools via MCP servers, and RAG over runbooks
                                   -> human approval -> execute -> verify
```

## Current phase: OpsPilot AI, built in this order

1. **LangGraph agents + RAG** (`opspilot-ai/agents/`, `opspilot-ai/rag/`) using **fake tools** (plain Python
   functions with hard-coded data for the Redis-timeout scenario). **<- we are here**
2. **MCP servers** (`mcp-servers/`), then swap the fake tools for MCP tools
3. **Anomaly detection** (`opspilot-ai/ml/`), last

Do not touch MCP servers, ML, ShopLite, API or dashboard code unless I explicitly ask.

### Agent steps (one step per request)

| Step | Build                                    | Files                                           |
| ---- | ---------------------------------------- | ----------------------------------------------- |
| 0    | venv, requirements, one LLM call         | `opspilot-ai/requirements.txt`, `agents/llm.py` |
| 1    | Shared state                             | `agents/state.py`                               |
| 2    | Fake tools for the Redis scenario        | `agents/fake_tools.py`                          |
| 3    | Triage agent alone                       | `agents/triage.py`, `agents/run_triage.py`      |
| 4    | Investigator agent alone (tool calling)  | `agents/investigator.py`                        |
| 5    | Graph: Triage -> Investigator            | `agents/graph.py`                               |
| 6    | RAG: 3-4 runbooks + ingest into pgvector | `rag/runbooks/*.md`, `rag/ingest.py`            |
| 7    | RAG search function                      | `rag/search.py`                                 |
| 8    | Root Cause agent (evidence + RAG)        | `agents/root_cause.py`, update `graph.py`       |
| 9    | Remediation agent (proposal only)        | `agents/remediation.py`, update `graph.py`      |
| 10   | Human approval pause in terminal         | update `graph.py` (interrupt + checkpointer)    |

## How you must work

- Do **only** the step I ask for. Never build ahead, never add "while I'm here" extras.
- At most **1 to 2 files per step**, ideally under about 80 lines each.
- **Before** writing code: explain in 3 to 5 sentences what you will build and why.
- **After** writing code: explain the important lines in plain English.
- Always give the **exact command** to run it and the **output to expect**.
- Then **stop** and wait for me.
- If my request is unclear or would need more than one step, ask instead of guessing.
- If I ask "why" or "what does this line do", answer simply, like teaching a student.

## Code style

- Python 3.11, plain functions, type hints, short comments where the "why" is not obvious.
- **No** security, auth, retries, rate limiting, logging frameworks or heavy error handling unless I ask.
  We add those later on purpose.
- Use only libraries the step needs. If you add one, say why.
- Read settings (API keys, model names, DB URLs) from `.env`. Never hard-code secrets.
- Keep LLM calls at temperature 0 and use structured output where an agent must return JSON.

## Git rules

- Never commit to `main` (it is protected). Work on a branch: `feat/agents-step-<n>-<short-name>`.
- One commit per step, message format: `feat(agents): add triage agent` (see `CONTRIBUTING.md`).
- Never commit `.env`, API keys, `.venv/` or model files.
- Do not push or open pull requests unless I ask.

## Useful commands

```bash
cd opspilot-ai
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python -m agents.run_triage        # example: run a step's test script
```
