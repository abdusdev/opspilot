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

Change a port with `PROMETHEUS_HOST_PORT`, `JAEGER_HOST_PORT` or `LOKI_HOST_PORT`.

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

## Not here yet

Grafana dashboards, for people to look at. OpsPilot does not need them.
