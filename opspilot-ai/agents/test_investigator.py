"""Unit tests for agents.investigator."""

import asyncio
import json
from types import SimpleNamespace
from unittest.mock import patch

from agents.investigator import MAX_TOOL_CALLS, investigate


class FakeTool:
    name = "get_metrics"

    def __init__(self, statuses: list[str]) -> None:
        self.args_schema = {"properties": {"service": {"type": "string"}}}
        self._statuses = iter(statuses)
        self.calls = 0

    async def ainvoke(self, _call: dict) -> SimpleNamespace:
        self.calls += 1
        status = next(self._statuses, "ok")
        if status == "error":
            return SimpleNamespace(status="error", text="unknown service")
        return SimpleNamespace(status="ok", text=json.dumps({"summary": "p95 is 1200ms"}))


class FakeMCPClient:
    def __init__(self, tool: FakeTool) -> None:
        self._tool = tool

    async def get_tools(self) -> list[FakeTool]:
        return [self._tool]


class FakeLLM:
    def __init__(self, responses: list[SimpleNamespace]) -> None:
        self._responses = iter(responses)

    def bind_tools(self, _tools: list) -> "FakeLLM":
        return self

    async def ainvoke(self, _messages: list) -> SimpleNamespace:
        return next(self._responses, SimpleNamespace(tool_calls=[]))


def test_error_reply_not_kept_as_evidence() -> None:
    tool = FakeTool(["error", "ok"])
    llm = FakeLLM(
        [
            SimpleNamespace(tool_calls=[{"name": "get_metrics", "args": {}, "id": "1"}]),
            SimpleNamespace(tool_calls=[{"name": "get_metrics", "args": {}, "id": "2"}]),
            SimpleNamespace(tool_calls=[]),
        ]
    )
    with (
        patch("agents.investigator.MultiServerMCPClient", return_value=FakeMCPClient(tool)),
        patch("agents.investigator.get_llm", return_value=llm),
    ):
        evidence = asyncio.run(investigate({"triage": {"service": "orders"}}))

    assert len(evidence) == 1
    assert evidence[0]["id"] == "E1"
    assert evidence[0]["summary"] == "p95 is 1200ms"


def test_stops_at_max_tool_calls() -> None:
    tool = FakeTool(["ok"] * 20)
    always_call = [
        SimpleNamespace(tool_calls=[{"name": "get_metrics", "args": {}, "id": str(i)}])
        for i in range(20)
    ]
    llm = FakeLLM(always_call)
    with (
        patch("agents.investigator.MultiServerMCPClient", return_value=FakeMCPClient(tool)),
        patch("agents.investigator.get_llm", return_value=llm),
    ):
        evidence = asyncio.run(investigate({"triage": {"service": "orders"}}))

    assert tool.calls == MAX_TOOL_CALLS
    assert len(evidence) == MAX_TOOL_CALLS
