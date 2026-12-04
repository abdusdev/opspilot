# Architecture

How the three layers fit together and how data moves between them.
Anything marked **proposed** still needs team agreement.

## Three layers

```mermaid
flowchart TB
  subgraph shop["ShopLite: the shop we break"]
    web["web (Next.js)"] --> gateway["gateway (NestJS)"]
    gateway --> orders["orders (NestJS)"]
    orders --> payments["payments (NestJS)"]
    gateway --> shopdb[("ShopLite Postgres")]
    orders --> shopdb
    payments --> redis[("Redis")]
  end

  subgraph mon["Monitoring: no AI"]
    collector["OpenTelemetry Collector"] --> prom["Prometheus"]
    collector --> loki["Loki"]
    collector --> jaeger["Jaeger"]
  end

  subgraph ops["OpsPilot"]
    ai["AI (Python)"] --> mcp["MCP servers"]
    ai -->|"saves incident data"| api["API (NestJS)"]
    api -->|"questions and decisions (proposed)"| ai
    api --> opsdb[("OpsPilot Postgres")]
    dash["Dashboard (Next.js)"] <--> api
  end

  shop -->|"logs, metrics, traces"| collector
  ai -->|"reads metrics to detect anomalies"| prom
  mcp -->|"reads"| prom
  mcp -->|"reads"| loki
  mcp -->|"reads"| jaeger
  mcp -->|"approved fixes only"| shop
```

`orders` reaches Postgres and `payments` reaches Redis through Toxiproxy, so that faults can be injected.
Grafana shows the monitoring data to people. OpsPilot does not depend on it.

## Rules

- ShopLite contains no AI and sends nothing to OpsPilot directly. OpsPilot pulls what it needs from monitoring.
- The AI saves incident data by calling the OpsPilot API, which writes it to the database.
- The dashboard talks only to the API, never to the database or the AI.
- Nothing is changed until a person approves it.

## Data stores

| Store | Holds |
| --- | --- |
| ShopLite Postgres | users, products, orders |
| Redis | short-lived payment data |
| Prometheus, Loki, Jaeger | metrics, logs and traces, each in its own storage (not Postgres) |
| OpsPilot Postgres | incidents, evidence, proposals, approvals, runbook embeddings (pgvector) |

## Incident flow: detection to verification

```mermaid
sequenceDiagram
  participant Mon as Monitoring
  participant AI as OpsPilot AI
  participant API as OpsPilot API
  participant UI as Dashboard
  AI->>Mon: check metrics on a timer
  Mon-->>AI: abnormal values
  AI->>API: create incident
  UI->>API: open the incident
  AI->>Mon: pull logs and traces
  AI->>API: steps, evidence, root cause
  API-->>UI: live steps (Server-Sent Events)
  AI->>API: proposed fix
  API-->>UI: waiting for approval
```

| Step | What happens | Status |
| --- | --- | --- |
| 1 | Isolation Forest flags abnormal metrics and Random Forest guesses the fault type | `detected` |
| 2 | The agents gather evidence and find the root cause | `investigating` |
| 3 | The Remediation agent proposes a fix | `awaiting_approval` |
| 4 | A person approves, and `actions-mcp` applies the fix | `executing` |
| 5 | The AI checks whether the symptoms went away | `resolved` or `fix_ineffective` |

An incident can also end as `no_incident` (nothing is wrong), `rejected`, or `failed`
(the investigation or action could not finish).

A question typed on the dashboard (`POST /api/ask`) starts an investigation without waiting for detection.
How often the AI checks metrics is not decided yet.

## Approve and reject flow

```mermaid
sequenceDiagram
  actor Person
  participant UI as Dashboard
  participant API as OpsPilot API
  participant AI as OpsPilot AI
  participant MCP as actions-mcp
  alt Approve
    Person->>UI: click Approve
    UI->>API: POST /api/incidents/:id/approve
    API->>API: record approval in actions_audit
    API->>AI: decision is approved (proposed)
    AI->>MCP: run the action with its idempotency key
    MCP->>MCP: refuse unless an approved record exists
    MCP-->>AI: result
    AI->>API: verification result
    API-->>UI: resolved or fix_ineffective
  else Reject
    Person->>UI: give a reason and click Reject
    UI->>API: POST /api/incidents/:id/reject
    API->>API: save the reason, status rejected
    API->>AI: decision is rejected (proposed)
    API-->>UI: rejected, nothing is run
  end
```

**How the AI learns of the decision (proposed):** the API saves it first and then calls the AI.
Recording who approved needs dashboard sign-in, which is not designed yet.
