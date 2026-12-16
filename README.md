# OpsPilot

AI-powered incident investigation and resolution platform (CS351 Artificial Intelligence, semester project).

We build a small online shop (**ShopLite**), monitor it like a real company, break it on purpose, and **OpsPilot**
finds what broke, explains why with real evidence, and fixes it only after a human clicks **Approve**.

> The AI never guesses and never acts alone.

## Three layers

The system has three layers. The remaining folders are shared by all of them.

| Layer | What it is | Folders |
| --- | --- | --- |
| **ShopLite** | the shop we break | `shoplite/` |
| **Monitoring** | collects and stores logs, metrics and traces (no AI) | `observability/` |
| **OpsPilot** | AI, API and dashboard | `opspilot-ai/`, `mcp-servers/`, `opspilot-api/`, `dashboard/` |
| _Shared and testing_ | agreements, documents and fault testing | `contracts/`, `docs/`, `chaos/`, `evals/` |

## Folder tree

Entries marked `(planned)` have not been created yet.

```text
opspilot/
├── shoplite/                 ShopLite: the shop
│   ├── web/                  (planned) storefront
│   ├── gateway/              (planned) sign-in and entry point
│   ├── orders/               (planned) products, orders, invoices
│   ├── payments/             (planned) simulated payments
│   └── k6/                   (planned) load script
├── observability/            Monitoring: Collector, Prometheus, Loki, Jaeger, Grafana
├── opspilot-ai/              OpsPilot: Python AI
│   ├── agents/
│   ├── ml/
│   └── rag/
│       └── runbooks/
├── mcp-servers/              OpsPilot: Python tool servers
│   ├── telemetry_mcp/        (planned)
│   ├── knowledge_mcp/        (planned)
│   └── actions_mcp/          (planned)
├── opspilot-api/             OpsPilot: API
├── dashboard/                OpsPilot: web UI
├── contracts/                shared JSON shapes, tool list, endpoints
├── chaos/                    fault injection scripts
├── evals/                    evaluation
├── docs/                     design documents and report
├── .github/                  CI and templates
├── docker-compose.yml        (planned)
├── Makefile                  (planned)
├── .env.example
├── .gitignore
├── CONTRIBUTING.md
└── README.md
```

## Repository layout

| Folder | What lives here | Owner |
| --- | --- | --- |
| `shoplite/` | Next.js storefront (`web/`), NestJS services (`gateway/`, `orders/`, `payments/`) + k6 load script | Person C |
| `chaos/` | fault-injection scripts and their ground-truth labels | Person B |
| `observability/` | OpenTelemetry Collector, Prometheus, Loki, Jaeger, Grafana configs | Person C |
| `opspilot-ai/ml/` | feature extraction, Isolation Forest, Random Forest | Person B |
| `opspilot-ai/agents/` | LangGraph graph and the 4 agents | Person A |
| `opspilot-ai/rag/` | runbooks and the ingestion script (pgvector) | Person A |
| `mcp-servers/` | telemetry-mcp, knowledge-mcp, actions-mcp | Person A |
| `opspilot-api/` | NestJS + TypeScript API | Person C |
| `dashboard/` | Next.js web UI (incidents, approve/reject) | Person C |
| `evals/` | scenarios, recorded tool outputs, evaluation harness | Person B |
| `contracts/` | shared JSON shapes, tool list, API endpoints (change only with everyone's approval) | Everyone |
| `docs/` | design docs, diagrams, report material | Everyone |

TypeScript backends use NestJS and web apps use Next.js. The AI side (`opspilot-ai/`, `mcp-servers/`) is Python.

## How we work

Read [CONTRIBUTING.md](CONTRIBUTING.md) before your first commit. Short version:

1. Every task is a GitHub Issue on the project board.
2. Work on a branch: `feat/<issue-number>-<short-name>`.
3. Open a pull request, CI must pass, one teammate must approve.
4. Squash and merge. Never push directly to `main`.

## Running locally (once the stack exists)

```bash
cp .env.example .env      # add your LLM API key
make up                   # start all containers
make chaos SCENARIO=redis # break something
make reset                # remove all faults
make down                 # stop everything
```

Needs Docker Desktop with about 8 GB of free RAM.

### Ports (localhost only)

- `dashboard`: `http://127.0.0.1:3001`
- `opspilot-api`: `http://127.0.0.1:4100`
- `opspilot-db` (Postgres + pgvector): `127.0.0.1:5433`
