# OpsPilot AI (Python)

- `ml/`: features, Isolation Forest anomaly detector, Random Forest classifier (Person B)
- `agents/`: LangGraph graph with Triage, Investigator, Root Cause, Remediation agents (Person A)
- `rag/`: runbooks and ingestion into pgvector (Person A)
- `agents/service.py`: the web service the API calls (Person A)

## Run the service

From this folder, with the telemetry and actions MCP servers and the API running:

```bash
uvicorn agents.service:app --port 8000
```

It reads the model settings from `.env`. `OPSPILOT_API_URL` is where the API is (default
`http://127.0.0.1:4100`). With `actions-mcp` running (`ACTIONS_MCP_URL`), an approved fix is run, and after
`VERIFY_WAIT_SECONDS` (75) the agents check the shop and the incident ends `resolved` or `fix_ineffective`.
