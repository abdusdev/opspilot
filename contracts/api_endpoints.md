# NestJS API endpoints

## Dashboard → API

| Method + path | Does |
| --- | --- |
| `GET /api/incidents` | list incidents, newest first |
| `GET /api/incidents/:id` | one incident with triage, evidence, root cause, proposal, timeline |
| `GET /api/incidents/:id/stream` | live agent steps (Server-Sent Events) |
| `POST /api/ask` | start an investigation from a question |
| `POST /api/incidents/:id/approve` | approve the proposed action |
| `POST /api/incidents/:id/reject` | reject; body `{ "reason": "..." }` is required |
| `GET /api/metrics` | OpsPilot's own Prometheus metrics |

## AI → API (internal)

The Python AI saves incident data through these calls. Field names follow `incident_state.json`.
The API sets the incident status. These paths must not be reachable from outside the system.

| Method + path | Does | Status afterwards |
| --- | --- | --- |
| `POST /internal/incidents` | create an incident | `detected` |
| `POST /internal/incidents/:id/steps` | add an investigation step | `investigating` |
| `POST /internal/incidents/:id/evidence` | add one piece of evidence | unchanged |
| `PUT /internal/incidents/:id/findings` | save triage and root cause | unchanged |
| `PUT /internal/incidents/:id/proposal` | submit the proposed fix | `awaiting_approval` |
| `PUT /internal/incidents/:id/result` | report the outcome | as reported |

### `POST /internal/incidents`

```json
{
  "signal": {"service": "payments", "anomaly_score": 0.91, "window_start": "2026-11-25T20:14:00Z"},
  "ml_hint": {"label": "redis_timeout", "probability": 0.84}
}
```

Response `201`: `{"incident_id": 12, "status": "detected"}`

### `POST /internal/incidents/:id/steps`

```json
{"agent": "investigator", "message": "Checking slow traces for payments"}
```

Response `201`: `{"step_id": 3}`. The API forwards each step to `GET /api/incidents/:id/stream`.

### `POST /internal/incidents/:id/evidence`

```json
{"id": "E1", "tool": "get_slow_traces", "summary": "4.8 s spent in redis GET"}
```

Response `201`: `{"id": "E1"}`

### `PUT /internal/incidents/:id/findings`

Either field may be left out.

```json
{
  "triage": {"service": "payments", "severity": "high", "type": "latency"},
  "root_cause": {"component": "redis", "explanation": "Redis is slow, so payments, orders and gateway wait on it.", "evidence_ids": ["E1", "E2"], "confidence": "high"}
}
```

Response `200`: `{"incident_id": 12}`

### `PUT /internal/incidents/:id/proposal`

```json
{"action": "restart_container", "target": "redis", "reason": "Runbook: Redis connection issues", "risk": "low", "idempotency_key": "incident-12:restart_container:redis"}
```

Response `200`: `{"incident_id": 12, "status": "awaiting_approval"}`

### `PUT /internal/incidents/:id/result`

`status` is `resolved`, `fix_ineffective`, `no_incident` or `failed`. `verification` may be `null`.

```json
{"status": "resolved", "verification": {"checked_at": "2026-11-25T20:21:00Z", "summary": "payments p95 is back to normal"}}
```

Response `200`: `{"incident_id": 12, "status": "resolved"}`

## API → AI (internal)

Served by the Python AI.

### `POST /investigations`

Sent after `POST /api/ask`. The API creates the incident first, so the dashboard has an ID to follow.

```json
{"incident_id": 13, "question": "Why is checkout slow?"}
```

Response `202`: `{"incident_id": 13}`

### `POST /incidents/:id/decision`

Sent after the API has saved an approval or rejection. `decision` is `approved` or `rejected`.
`reason` is required when rejected. On approval the status becomes `executing`; on rejection nothing is run.

```json
{"decision": "approved", "by": "user-1", "at": "2026-11-25T20:18:00Z", "reason": null, "idempotency_key": "incident-12:restart_container:redis"}
```

Response `202`: `{"incident_id": 12}`

## Errors

| Code | Meaning |
| --- | --- |
| `400` | the body is missing or invalid |
| `404` | no such incident |
| `409` | the call does not fit the incident's current status |

## Who writes which database tables

All tables are in the OpsPilot database. The AI agents never write incident tables directly.

| Table | Written by | Read by |
| --- | --- | --- |
| `incidents` (signal, hint, triage, root cause, proposal, approval, verification) | API | API, `knowledge-mcp` |
| `incident_steps` | API | API |
| `evidence` | API | API |
| `actions_audit` | API adds the approval record; `actions-mcp` adds a log entry for every call | `actions-mcp`, API |
| runbook sections and embeddings | `rag/ingest.py` | `knowledge-mcp` |
