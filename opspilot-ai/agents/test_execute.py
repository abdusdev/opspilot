"""Unit tests for agents.execute with fake MCP and API callbacks."""

from typing import Any

from agents.execute import run_fix, tool_call


def test_tool_call_restart_container() -> None:
    name, args = tool_call({"action": "restart_container", "target": "redis"}, "k1")
    assert name == "restart_container"
    assert args == {"name": "redis", "idempotency_key": "k1"}


def test_tool_call_rollback_service() -> None:
    name, args = tool_call({"action": "rollback_service", "target": "payments"}, "k2")
    assert name == "rollback_service"
    assert args == {"name": "payments", "idempotency_key": "k2"}


def test_tool_call_set_config() -> None:
    name, args = tool_call(
        {
            "action": "set_config",
            "target": "orders",
            "key": "DB_POOL_MAX",
            "value": "20",
        },
        "k3",
    )
    assert name == "set_config"
    assert args == {
        "service": "orders",
        "key": "DB_POOL_MAX",
        "value": "20",
        "idempotency_key": "k3",
    }


def test_run_fix_success() -> None:
    steps: list[tuple[int, str, str]] = []
    results: list[tuple[int, str, dict[str, Any] | None]] = []
    called: list[tuple[str, dict[str, Any]]] = []

    ok = run_fix(
        1,
        {"action": "restart_container", "target": "redis"},
        "k1",
        step_fn=lambda iid, agent, msg: steps.append((iid, agent, msg)),
        result_fn=lambda iid, st, ver: results.append((iid, st, ver)),
        call_tool=lambda name, args: called.append((name, args)),
    )

    assert ok is True
    assert called == [("restart_container", {"name": "redis", "idempotency_key": "k1"})]
    assert len(steps) == 2
    assert results == []


def test_run_fix_refused_reports_failed() -> None:
    steps: list[tuple[int, str, str]] = []
    results: list[tuple[int, str, dict[str, Any] | None]] = []

    def fail_tool(_name: str, _args: dict[str, Any]) -> None:
        raise RuntimeError("not approved")

    ok = run_fix(
        2,
        {"action": "restart_container", "target": "redis"},
        "k1",
        step_fn=lambda iid, agent, msg: steps.append((iid, agent, msg)),
        result_fn=lambda iid, st, ver: results.append((iid, st, ver)),
        call_tool=fail_tool,
    )

    assert ok is False
    assert len(results) == 1
    assert results[0][0] == 2
    assert results[0][1] == "failed"
    assert results[0][2] is not None
    assert "not approved" in results[0][2]["summary"]
