"""The whole graph with LLM_PROVIDER=fake: the real agents, with only the telemetry tools and runbooks faked."""

import importlib
import json
import sys
from types import ModuleType
from unittest.mock import patch

import pytest
from langchain_core.tools import StructuredTool

fake_search = ModuleType("rag.search")
fake_search.search_runbooks = lambda query, k=3: []  # type: ignore[attr-defined]
with patch.dict(sys.modules, {"rag.search": fake_search}):
    graph = importlib.import_module("agents.graph").graph
    investigator = importlib.import_module("agents.investigator")

# What telemetry-mcp writes for a healthy shop; each fault changes a line or two.
HEALTHY = {
    "get_error_rate:gateway": "gateway failed 0 of 900 requests (0.0%) in the last 5 min; 30 min earlier: 0.0%.",
    "get_error_rate:payments": "payments failed 0 of 900 requests (0.0%) in the last 5 min; 30 min earlier: 0.0%.",
    "get_redis_latency": "Redis p95 latency is 3 ms over the last 5 min, with 0 failed commands; 30 min earlier it was 3 ms.",
    "get_db_pool:orders": "orders is using 1 of 20 database connections with 0 requests waiting (most waiting in the last 5 min: 0).",
    "get_latency:orders": "orders p95 latency is 40 ms over the last 5 min; 30 min earlier it was 40 ms.",
    "search_logs:payments": "0 error log lines in payments in the last 5 min.",
}


def run(monkeypatch: pytest.MonkeyPatch, changes: dict[str, str], thread: str) -> dict:
    summaries = {**HEALTHY, **changes}

    def tool(name: str) -> StructuredTool:
        async def call(**args: object) -> str:
            service = args.get("service")
            return json.dumps({"summary": summaries[f"{name}:{service}" if service else name]})

        schema = {"type": "object", "properties": {"service": {"type": "string"}, "minutes": {"type": "integer"}}}
        return StructuredTool(name=name, description=name, args_schema=schema, coroutine=call)

    class Client:
        def __init__(self, servers: dict) -> None:
            pass

        async def get_tools(self) -> list:
            return [tool(name) for name in ("get_error_rate", "get_redis_latency", "get_db_pool", "get_latency", "search_logs")]

    monkeypatch.setenv("LLM_PROVIDER", "fake")
    monkeypatch.setattr(investigator, "MultiServerMCPClient", Client)
    state = {"incident_id": 1, "status": "detected", "signal": {"service": "gateway", "anomaly_score": 0.9, "window_start": "now"}}
    return graph.invoke(state, {"configurable": {"thread_id": thread}})


@pytest.mark.parametrize(
    "changes, action, target, setting",
    [
        ({"get_redis_latency": "Redis p95 latency is 3 ms over the last 5 min, with 40 failed commands; 30 min earlier it was 3 ms."},
         "restart_container", "redis", None),
        ({"get_db_pool:orders": "orders is using 2 of 2 database connections with 9 requests waiting (most waiting in the last 5 min: 12)."},
         "set_config", "orders", ("DB_POOL_MAX", "20")),
        ({"get_error_rate:payments": "payments failed 270 of 900 requests (30.0%) in the last 5 min; 30 min earlier: 0.0%."},
         "rollback_service", "payments", None),
        ({"get_latency:orders": "orders p95 latency is 2400 ms over the last 5 min; 30 min earlier it was 40 ms."},
         "set_config", "orders", ("SLOW_QUERY_ENABLED", "false")),
    ],
)
def test_each_fault_ends_waiting_for_approval(monkeypatch, changes, action, target, setting) -> None:
    final = run(monkeypatch, changes, f"{action}-{target}-{setting}")

    proposal = final["proposal"]
    assert (proposal["action"], proposal["target"]) == (action, target)
    assert setting is None or (proposal["key"], proposal["value"]) == setting
    assert final["root_cause"]["explanation"].startswith("[stand-in model")
    assert final["status"] == "awaiting_approval"


def test_a_healthy_shop_is_no_incident(monkeypatch) -> None:
    assert run(monkeypatch, {}, "healthy")["status"] == "no_incident"
