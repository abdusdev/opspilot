# Observability

What watches ShopLite. No AI here, and no ShopLite service depends on it. Owner: Person C.

```text
ShopLite metrics  <── scraped every 5 s ── Prometheus
ShopLite traces   ──> Collector ──> Jaeger
ShopLite logs     ──> Docker log files ──> Collector ──> Loki
```

It starts with the shop: `docker compose up -d --build`.

| Tool | Holds | On your computer | Inside Docker |
| --- | --- | --- | --- |
| Prometheus | metrics | http://localhost:9090 | `prometheus:9090` |
| Jaeger | traces | http://localhost:16686 | `jaeger:16686` |
| Loki | logs | http://localhost:3100 (API only, no page) | `loki:3100` |
| Grafana | the dashboard, for people | http://localhost:3002 | `grafana:3000` |

Change a port with `PROMETHEUS_HOST_PORT`, `JAEGER_HOST_PORT`, `LOKI_HOST_PORT` or `GRAFANA_HOST_PORT`.

## Finding things

- **Which service:** metrics use the label `job` (`{job="orders"}`), logs use `service_name`
  (`{service_name="orders"}`), and traces use the service name. All three are `gateway`, `orders` or `payments`.
- **Log lines:** the line is the service's own JSON. `{service_name="payments"} | json` splits it into fields.
- **From a log to its trace:** copy the line's `trace_id` into Jaeger.

The collector takes logs only from this project's `gateway`, `orders` and `payments` containers.

## How long data is kept

| Data | Survives a restart of its container |
| --- | --- |
| Metrics | yes, in a Docker volume |
| Logs and traces | until the container is recreated (logs) or restarted (traces) |

## Grafana

For people to look at. OpsPilot does not need it, and it does not start with the shop:

```bash
docker compose --profile dashboards up -d grafana
```

Open http://localhost:3002 and sign in as `admin`. The password is `GRAFANA_ADMIN_PASSWORD` in `.env`, or `admin` if you
have not set it (the port is open on your computer only). Nobody can sign up, and there is no anonymous access.

The data sources (Prometheus, Loki, Jaeger) and the **ShopLite** dashboard are files in `observability/grafana/`, loaded
when Grafana starts. To change the dashboard, edit `dashboards/shoplite.json` and restart Grafana: changes made in the
browser are not saved.

| Panel | Shows | A fault that moves it |
| --- | --- | --- |
| Requests per second | customer traffic per service | |
| Error rate | share of failed requests | bad payments release |
| Latency, 95th percentile | slowest 1 in 20 requests | slow query, database pool |
| Redis command time | average Redis command | Redis latency |
| Database connections | in use and waiting | database pool |
| Error log lines per second | `level="error"` lines from Loki | |

The error-log panel is empty while there are no error lines, which is normal.
