from agents.investigator import investigator_node
from agents.state import IncidentState

example_state: IncidentState = {
    "incident_id": 12,
    "status": "investigating",
    "signal": {
        "service": "payments",
        "anomaly_score": 0.91,
        "window_start": "2026-11-25T20:14:00Z",
    },
    "ml_hint": {"label": "redis_timeout", "probability": 0.84},
    "triage": {"service": "payments", "severity": "high", "type": "latency"},
}

if __name__ == "__main__":
    result = investigator_node(example_state)

    print("Tools called:")
    for item in result["evidence"]:
        print(f"- {item['tool']}")

    print("\nFinal evidence:")
    print(result["evidence"])
