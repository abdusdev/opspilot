"""knowledge-mcp against a made-up store."""

import asyncio
import json

import pytest
from knowledge_mcp.runbooks import RunbookStore
from knowledge_mcp.server import create_server
from knowledge_mcp.store import NotConnected, PastIncident, RunbookSection
from mcp.server.fastmcp.exceptions import ToolError


class Store:
    def __init__(self, sections=(), incidents=()):
        self.sections = list(sections)
        self.incidents = list(incidents)

    async def runbook_sections(self, query, k):
        return self.sections

    async def resolved_incidents(self, query, k):
        return self.incidents


def call(store, tool, arguments):
    async def run():
        result = await create_server(store).call_tool(tool, arguments)
        return result[1] if isinstance(result, tuple) else json.loads(result[0].text)

    return asyncio.run(run())


def incident(number, status="resolved"):
    return PastIncident(number, status, "payments", "redis", "Redis is slow.", "restart_container", "redis")


def test_offers_exactly_the_tools_in_the_contract():
    server = create_server(Store())
    tools = {tool.name: tool.inputSchema for tool in asyncio.run(server.list_tools())}
    assert set(tools) == {"search_runbooks", "search_past_incidents"}
    for schema in tools.values():
        assert set(schema["required"]) == {"query", "k"}
        assert schema["properties"]["k"]["minimum"] == 1
        assert schema["properties"]["k"]["maximum"] == 5


@pytest.mark.parametrize("tool", ["search_runbooks", "search_past_incidents"])
@pytest.mark.parametrize("arguments", [{"query": "redis", "k": 0}, {"query": "redis", "k": 6}, {"query": "", "k": 1}])
def test_refuses_inputs_outside_the_contract(tool, arguments):
    with pytest.raises(ToolError):
        call(Store(), tool, arguments)


@pytest.mark.parametrize("tool", ["search_runbooks", "search_past_incidents"])
def test_not_connected_is_not_the_same_as_nothing_found(tool):
    with pytest.raises(ToolError, match="not connected"):
        call(NotConnected(), tool, {"query": "redis", "k": 3})
    assert call(Store(), tool, {"query": "redis", "k": 3})["summary"].startswith("No ")


def test_runbook_sections_come_with_their_score_and_no_more_than_k():
    sections = [RunbookSection("redis.md", "How to fix", "Restart redis. " * 500, 0.8234)] * 3
    result = call(Store(sections=sections), "search_runbooks", {"query": "redis\ntimeouts", "k": 2})
    assert len(result["sections"]) == 2
    assert result["sections"][0]["similarity"] == 0.823
    assert len(result["sections"][0]["text"]) == 2500
    assert "redis.md" in result["summary"]
    assert "\n" not in result["summary"]


def test_rows_from_the_rag_search_become_runbook_sections():
    asked = []

    def search(query, k):
        asked.append((query, k))
        return [{"source": "redis-latency.md", "title": "Redis latency - Fix", "text": "Restart.", "score": 0.7}]

    result = call(RunbookStore(search), "search_runbooks", {"query": "redis", "k": 3})
    assert asked == [("redis", 3)]
    assert result["sections"] == [
        {"runbook": "redis-latency.md", "heading": "Redis latency - Fix", "text": "Restart.", "similarity": 0.7}
    ]
    with pytest.raises(ToolError, match="Past incidents are not connected"):
        call(RunbookStore(search), "search_past_incidents", {"query": "redis", "k": 3})


def test_a_failed_search_says_what_to_check():
    def search(query, k):
        raise KeyError("OPSPILOT_DB_URL")

    with pytest.raises(ToolError, match="Runbook search failed.*OPSPILOT_DB_URL is set"):
        call(RunbookStore(search), "search_runbooks", {"query": "redis", "k": 3})


def test_only_resolved_incidents_are_returned():
    store = Store(incidents=[incident(1, "fix_ineffective"), incident(2), incident(3, "rejected")])
    result = call(store, "search_past_incidents", {"query": "slow checkout", "k": 5})
    assert [item["incident_id"] for item in result["incidents"]] == [2]
    assert result["incidents"][0]["root_cause"] == {"component": "redis", "explanation": "Redis is slow."}
    assert result["incidents"][0]["fix"] == {"action": "restart_container", "target": "redis"}
    assert "restart_container(redis)" in result["summary"]
