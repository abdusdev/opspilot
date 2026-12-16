"""Unit tests for agents.remediation."""

from unittest.mock import patch

from agents.remediation import ProposalOutput, remediation_node


class FakeStructuredLLM:
    def __init__(self, output: ProposalOutput) -> None:
        self._output = output

    def with_structured_output(self, _schema: type) -> "FakeStructuredLLM":
        return self

    def invoke(self, _prompt: str) -> ProposalOutput:
        return self._output


def _state() -> dict:
    return {
        "incident_id": 42,
        "root_cause": {"explanation": "DB pool exhausted"},
        "evidence": [{"id": "E1", "tool": "get_metrics", "summary": "pool full"}],
    }


def test_idempotency_key_format() -> None:
    out = ProposalOutput(
        action="restart_container",
        target="redis",
        reason="Redis timed out",
        risk="low",
    )
    with patch("agents.remediation.get_llm", return_value=FakeStructuredLLM(out)):
        res = remediation_node(_state())

    assert res["status"] == "awaiting_approval"
    assert res["proposal"]["idempotency_key"] == "incident-42:restart_container:redis"


def test_set_config_allows_valid_db_pool_max_and_slow_query() -> None:
    valid_pool = ProposalOutput(
        action="set_config",
        target="orders",
        reason="Pool too small",
        risk="low",
        key="DB_POOL_MAX",
        value="20",
    )
    with patch("agents.remediation.get_llm", return_value=FakeStructuredLLM(valid_pool)):
        res = remediation_node(_state())
    assert res["status"] == "awaiting_approval"
    assert res["proposal"]["key"] == "DB_POOL_MAX"
    assert res["proposal"]["value"] == "20"

    valid_slow = ProposalOutput(
        action="set_config",
        target="orders",
        reason="Disable slow query",
        risk="low",
        key="SLOW_QUERY_ENABLED",
        value="false",
    )
    with patch("agents.remediation.get_llm", return_value=FakeStructuredLLM(valid_slow)):
        res2 = remediation_node(_state())
    assert res2["status"] == "awaiting_approval"
    assert res2["proposal"]["key"] == "SLOW_QUERY_ENABLED"
    assert res2["proposal"]["value"] == "false"


def test_set_config_rejects_out_of_range_or_unknown_key() -> None:
    bad_pool = ProposalOutput(
        action="set_config",
        target="orders",
        reason="Too high",
        risk="low",
        key="DB_POOL_MAX",
        value="200",
    )
    with patch("agents.remediation.get_llm", return_value=FakeStructuredLLM(bad_pool)):
        res = remediation_node(_state())
    assert res["status"] == "failed"
    assert res["proposal"]["action"] == "none"


def test_none_means_nothing_to_approve() -> None:
    none_out = ProposalOutput(
        action="none",
        target="orders",
        reason="No safe fix",
        risk="high",
    )
    with patch("agents.remediation.get_llm", return_value=FakeStructuredLLM(none_out)):
        res = remediation_node(_state())
    assert res["status"] == "failed"
    assert res["proposal"]["action"] == "none"
