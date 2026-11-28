from langgraph.graph import END, START, StateGraph

from agents.investigator import investigator_node
from agents.state import IncidentState
from agents.triage import triage

graph_builder = StateGraph(IncidentState)
graph_builder.add_node("triage", triage)
graph_builder.add_node("investigator", investigator_node)
graph_builder.add_edge(START, "triage")
graph_builder.add_edge("triage", "investigator")
graph_builder.add_edge("investigator", END)

graph = graph_builder.compile()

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
    result = graph.invoke(example_state)
    print(result)
