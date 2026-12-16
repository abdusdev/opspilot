# OpsPilot AI (Python)

- `ml/`: features, Isolation Forest anomaly detector, Random Forest classifier (Person B)
- `agents/`: LangGraph graph with Triage, Investigator, Root Cause, Remediation agents (Person A)
- `rag/`: runbooks and ingestion into pgvector (Person A)
- `agents/service.py`: the web service the API calls (Person A)

## Run the service

From this folder, with the telemetry MCP server and the API running:

```bash
uvicorn agents.service:app --port 8000
```

It reads the model settings from `.env`. Besides the two calls of the API (`/investigations`, `/incidents/:id/decision`)
it has `POST /detections`, which only the detector uses. `OPSPILOT_API_URL` is where the API is (default
`http://127.0.0.1:4100`). When a fix is approved, `service.py` runs it via `actions-mcp` (`ACTIONS_MCP_URL`, default `http://127.0.0.1:8003/mcp`) and then verifies the fix with `ml/detector.py` and `ml/predict.py`. Running approved fixes end-to-end requires `actions-mcp` (with `OPSPILOT_DB_URL` set), Prometheus, and trained models (`*.pkl` from `ml/train.py`).

## Detect faults on the running shop

With the shop, the API and the service above running, and the models trained (`python -m ml.train`, once):

```bash
python -m ml.detector
```

It reads Prometheus every 5 seconds. When the same fault holds for 6 readings in a row it creates the incident in the
API (`OPSPILOT_API_URL`, default `http://127.0.0.1:4100`) and tells this service to investigate it (`AI_URL`, default
`http://127.0.0.1:8000`). If the API is down it tries again; if this service is down it closes the incident as
`failed`.
