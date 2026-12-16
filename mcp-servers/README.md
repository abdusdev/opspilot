# MCP servers

`telemetry_mcp/`, `knowledge_mcp/`, `actions_mcp/`, built with the MCP Python SDK (FastMCP), Streamable HTTP.
Tool list: `contracts/mcp_tools.md`. Test each server alone with MCP Inspector before connecting agents. Owner: Person A.

| Server | Address | State |
| --- | --- | --- |
| `telemetry_mcp/` | `http://127.0.0.1:8001/mcp` | works against the running shop |
| `knowledge_mcp/` | `http://127.0.0.1:8002/mcp` | runbook search works; **past incidents are not connected yet** |
| `actions_mcp/` | `http://127.0.0.1:8003/mcp` | reads approvals from `actions_audit` when `OPSPILOT_DB_URL` is set; refuses changes otherwise |

All three read the repository's `.env`; a variable already set in the terminal wins.

Run the tests from the repository root: `pytest`.

## telemetry-mcp

Read-only tools over Prometheus, Loki and Jaeger. Needs Python 3.11 and the shop running (`docker compose up -d`).

```bash
cd mcp-servers
pip install -r requirements.txt
python -m telemetry_mcp          # http://127.0.0.1:8001/mcp
```

To try the tools by hand: `npx @modelcontextprotocol/inspector`, then connect to that address with Streamable HTTP.

| Setting | Default |
| --- | --- |
| `PROMETHEUS_URL` | `http://localhost:9090` |
| `LOKI_URL` | `http://localhost:3100` |
| `JAEGER_URL` | `http://localhost:16686` |
| `MCP_HOST`, `MCP_PORT` | `127.0.0.1`, `8001` |

The server has no sign-in, so keep it on `127.0.0.1` or inside the Docker network.

## What the tools answer

Every tool returns a one-line `summary`, which can be stored as evidence, plus the numbers behind it.

- "30 minutes ago" is the same window, ending 30 minutes earlier. A shop started more recently has no data there.
- Latency and error rate leave out `/health`. A `499` (the caller gave up) counts as an error.
- `rising_since`: since when p95 has been at least twice the earlier value and 100 ms above it.
- `search_logs`: `level` and `text` are optional, and `text` is case-sensitive.
- `get_slow_traces`: the slowest of the newest 200 traces in the last 15 minutes. `slowest_span` is the step with the
  most time of its own, not counting the steps inside it.

## knowledge-mcp

Read-only search over runbooks and resolved incidents.

Runbook search calls `opspilot-ai/rag/search.py`, so it needs that folder's packages and the OpsPilot database
(Postgres with pgvector), filled once with `rag/ingest.py`. `OPSPILOT_DB_URL` comes from your shell or `.env`.
From the repository root:

```bash
pip install -r mcp-servers/requirements.txt -r opspilot-ai/requirements.txt
python opspilot-ai/rag/ingest.py  # again after a runbook changes
cd mcp-servers
python -m knowledge_mcp           # http://127.0.0.1:8002/mcp
```

`MCP_HOST` and `MCP_PORT` default to `127.0.0.1` and `8002`. Like telemetry-mcp, it has no sign-in.

`search_past_incidents` answers that it is not connected: the `incidents` table, which the API writes, has no agreed
columns yet. To connect it, add `resolved_incidents` to the store in `knowledge_mcp/runbooks.py`.

## actions-mcp

The only server that changes the shop. It runs `docker compose` on the computer that runs the shop.

```bash
cd mcp-servers
pip install -r requirements.txt
OPSPILOT_DB_URL=postgresql://... python -m actions_mcp   # http://127.0.0.1:8003/mcp
```

| Setting | Default |
| --- | --- |
| `OPSPILOT_DB_URL` | _(unset)_ — uses `NotConnected` (refuses all changes, logs to stderr) |
| `SHOPLITE_COMPOSE_FILE` | `docker-compose.yml` in the repository root |
| `MCP_HOST`, `MCP_PORT` | `127.0.0.1`, `8003` |

It has no sign-in and controls Docker, so keep it on `127.0.0.1`.

When `OPSPILOT_DB_URL` is set, `actions-mcp` uses `PostgresAuditStore` (`actions_mcp/postgres.py`) to read approvals and log every call to the `actions_audit` table (created by `opspilot-api`). When unset, `get_container_status` works and every change is refused.

How it applies the contract:

- A change needs an approved record under its `idempotency_key` for the same action and target. For `set_config`,
  the record must also hold the same key and value.
- A key that already changed something returns the earlier result. A failed change can be tried again.
- `get_container_status` takes no key and needs no approval.
- "ShopLite containers" are `web`, `gateway`, `orders`, `payments`, `shop-db` and `redis`. Toxiproxy, `db-migrate`
  and the monitoring containers cannot be touched.
- `set_config` works on `orders`, the only service that reads those two settings. It recreates the container and
  keeps its other settings, so a second fault stays on.
- `rollback_service` takes `payments` from `v2` to `v1`. `gateway` and `orders` are allowed targets, but they are
  not built in versions, so the tool answers that there is nothing to go back to.

## Still to agree

- The columns of `incidents`.
- `proposal` in `contracts/incident_state.json` has only `action` and `target`. It has nowhere to put the key and
  value of `set_config`, so a person cannot yet approve a particular value (scenarios 2 and 4).
