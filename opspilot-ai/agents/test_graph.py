"""Unit tests for agents.state and agents.graph wiring with a fake LLM."""

import json
import sys
from types import ModuleType, SimpleNamespace
from typing import Any
from unittest.mock import patch

from langgraph.errors import GraphInterrupt


def _import_graph() -> Any:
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
        from agents.graph import (
            graph,
            investigator_node,
            remediation_node,
            root_cause_node,
        )
        from agents.remediation import ProposalOutput
        from agents.root_cause import RootCauseOutput
        from agents.triage import TriageOutput, triage

        nodes = (triage, investigator_node, root_cause_node, remediation_node)
        return graph, nodes, TriageOutput, RootCauseOutput, ProposalOutput


class FakeStructuredLLM:
    def __init__(self, output: Any) -> None:
        self._output = output

    def with_structured_output(self, _schema: type) -> "FakeStructuredLLM":
        return self

    def invoke(self, _prompt: str) -> Any:
        return self._output


class FakeInvestigatorTool:
    name = "get_metrics"

    def __init__(self) -> None:
        self.args_schema = {"properties": {"service": {"type": "string"}}}

    async def ainvoke(self, _call: dict) -> SimpleNamespace:
        return SimpleNamespace(status="ok", text=json.dumps({"summary": "slow"}))


class FakeMCPClient:
    async def get_tools(self) -> list[FakeInvestigatorTool]:
        return [FakeInvestigatorTool()]


class FakeInvestigatorLLM:
    def __init__(self) -> None:
        self._calls = 0

    def bind_tools(self, _tools: list) -> "FakeInvestigatorLLM":
        return self

    async def ainvoke(self, _messages: list) -> SimpleNamespace:
        self._calls += 1
        if self._calls == 1:
            return SimpleNamespace(
                tool_calls=[{"name": "get_metrics", "args": {}, "id": "1"}]
            )
        return SimpleNamespace(tool_calls=[])


def test_graph_wiring_adds_each_agents_state() -> None:
    graph, nodes, TriageOutput, RootCauseOutput, ProposalOutput = _import_graph()
    triage_fn, investigator_node, root_cause_node, remediation_node = nodes

    triage_llm = FakeStructuredLLM(
        TriageOutput(severity="high", type="latency", service="payments")
    )
    rc_llm = FakeStructuredLLM(
        RootCauseOutput(
            problem_found=True,
            component="redis",
            explanation="redis timed out",
            evidence_ids=["E1"],
            confidence="high",
            runbook="redis.md",
        )
    )
    rem_llm = FakeStructuredLLM(
        ProposalOutput(
            action="restart_container",
            target="redis",
            reason="timeout",
            risk="low",
        )
    )

    # The globals the nodes really use: a patch by module name can land on a second copy of the module.
    investigate = investigator_node.__globals__["investigate"]
    with (
        patch.dict(triage_fn.__globals__, {"get_llm": lambda: triage_llm}),
        patch.dict(
            investigate.__globals__,
            {"MultiServerMCPClient": lambda _servers: FakeMCPClient(), "get_llm": lambda: FakeInvestigatorLLM()},
        ),
        patch.dict(root_cause_node.__globals__, {"search_runbooks": lambda _query, k: [], "get_llm": lambda: rc_llm}),
        patch.dict(remediation_node.__globals__, {"get_llm": lambda: rem_llm}),
    ):
        config = {"configurable": {"thread_id": "test-incident-99"}}
        initial = {
            "incident_id": 99,
            "status": "detected",
            "signal": {"service": "payments"},
        }
        try:
            list(graph.stream(initial, config, stream_mode="updates"))
        except GraphInterrupt:
            pass
        state = graph.get_state(config).values

    assert state["triage"]["service"] == "payments"
    assert len(state["evidence"]) == 1
    assert state["root_cause"]["explanation"] == "redis timed out"
    assert state["proposal"]["action"] == "restart_container"
    assert state["status"] == "awaiting_approval"
