from agents.state import IncidentState
from agents.triage import triage

example_state: IncidentState = {
    "incident_id": 12,
    "status": "detected",
    "signal": {
        "service": "payments",
        "anomaly_score": 0.91,
        "window_start": "2026-11-25T20:14:00Z",
    },
    "ml_hint": {"label": "redis_timeout", "probability": 0.84},
}

if __name__ == "__main__":
    result = triage(example_state)
    print(result)
