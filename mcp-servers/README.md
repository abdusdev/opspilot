# MCP servers

`telemetry_mcp/`, `knowledge_mcp/`, `actions_mcp/`, built with the MCP Python SDK (FastMCP), Streamable HTTP.
Tool list: `contracts/mcp_tools.md`. Test each server alone with MCP Inspector before connecting agents. Owner: Person A.

Only `telemetry_mcp/` is built so far.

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

Run the tests from the repository root: `pytest`.
