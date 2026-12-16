"""Unit tests for agents.state and agents.graph wiring."""

import sys
from types import ModuleType
from unittest.mock import patch


def _import_graph():
    fake_st = ModuleType("sentence_transformers")
    fake_st.SentenceTransformer = lambda _name: None  # type: ignore[attr-defined]
    fake_pgvector = ModuleType("pgvector")
    fake_pgvector_psycopg = ModuleType("pgvector.psycopg")
    fake_pgvector_psycopg.register_vector = lambda _conn: None  # type: ignore[attr-defined]

    with patch.dict(
        sys.modules,
        {
            "sentence_transformers": fake_st,
            "pgvector": fake_pgvector,
            "pgvector.psycopg": fake_pgvector_psycopg,
        },
    ):
        from agents.graph import graph

        return graph


def test_graph_wiring_adds_each_agents_state() -> None:
    graph = _import_graph()
    triage_out = {"triage": {"severity": "high", "type": "latency", "service": "payments"}}
    inv_out = {"evidence": [{"id": "E1", "tool": "get_metrics", "summary": "slow"}]}
    rc_out = {"status": "investigating", "root_cause": {"explanation": "redis timeout"}}
    rem_out = {
        "status": "awaiting_approval",
        "proposal": {
            "action": "restart_container",
            "target": "redis",
            "reason": "timeout",
            "risk": "low",
            "idempotency_key": "incident-99:restart_container:redis",
        },
    }

    with (
        patch("agents.graph.triage", return_value=triage_out),
        patch("agents.graph.investigator_node", return_value=inv_out),
        patch("agents.graph.root_cause_node", return_value=rc_out),
        patch("agents.graph.remediation_node", return_value=rem_out),
    ):
        config = {"configurable": {"thread_id": "test-incident-99"}}
        initial = {"incident_id": 99, "status": "detected", "signal": {"service": "payments"}}
        list(graph.stream(initial, config, stream_mode="updates"))
        state = graph.get_state(config).values

    assert state["triage"]["service"] == "payments"
    assert len(state["evidence"]) == 1
    assert state["root_cause"]["explanation"] == "redis timeout"
    assert state["proposal"]["action"] == "restart_container"
    assert state["status"] == "awaiting_approval"
