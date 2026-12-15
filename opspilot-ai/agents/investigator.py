import asyncio
import json
import os

from agents.llm import get_llm
from agents.state import Evidence, IncidentState
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_mcp_adapters.client import MultiServerMCPClient

INVESTIGATOR_PROMPT = """You are the Investigator agent for OpsPilot, an incident-response assistant.
A Triage agent already decided which service is affected, how severe it is, and what kind of
problem this looks like. Use the tools you have to gather concrete evidence before you answer.
Call one tool at a time, look at what it returns, then decide if you need another tool. Once you
have enough evidence to explain what is wrong, reply in plain text instead of calling a tool.

The question is what is wrong right now, so ask each tool for the last 5 minutes. A longer window
mixes in problems that have already ended. The tools compare with 30 minutes earlier by themselves.

A slow or failing service is often only waiting on one it calls. Before you answer, check the error
rate of every service it calls, and of the ones those call, and read the error logs of any that fail.

Triage: {triage}
"""

# llm.py has already loaded .env, so the address can be changed there.
TELEMETRY_MCP_URL = os.environ.get("TELEMETRY_MCP_URL", "http://127.0.0.1:8001/mcp")
MAX_TOOL_CALLS = 10  # following the calls down to payments takes a few more


async def investigate(state: IncidentState, prompt: str = INVESTIGATOR_PROMPT) -> list[Evidence]:
    # Ask telemetry-mcp which tools it has. Each one comes back as a LangChain tool.
    client = MultiServerMCPClient(
        {"telemetry": {"url": TELEMETRY_MCP_URL, "transport": "streamable_http"}}
    )
    tools = await client.get_tools()
    # A precaution: Gemini is strict about lists of choices and may refuse an empty one.
    # search_logs lists "" for "any level", which leaving the level out also gives.
    for tool in tools:
        for argument in tool.args_schema["properties"].values():
            if "" in argument.get("enum", []):
                argument["enum"].remove("")
    tools_by_name = {tool.name: tool for tool in tools}

    llm = get_llm().bind_tools(tools)
    messages = [
        SystemMessage(prompt.format(triage=state["triage"], proposal=state.get("proposal"))),
        HumanMessage("Investigate this incident."),
    ]

    evidence: list[Evidence] = []
    calls_made = 0

    while calls_made < MAX_TOOL_CALLS:
        response = await llm.ainvoke(messages)
        messages.append(response)

        if not response.tool_calls:
            break

        for call in response.tool_calls:
            if calls_made >= MAX_TOOL_CALLS:
                break
            calls_made += 1

            reply = await tools_by_name[call["name"]].ainvoke(call)
            messages.append(reply)
            # A real tool can refuse, e.g. an unknown service. The model sees why; it is not evidence.
            if reply.status == "error":
                print(f"Tool {call['name']} failed: {reply.text}")  # so a failed run can be understood
                continue

            evidence.append(
                {
                    "id": f"E{len(evidence) + 1}",
                    "tool": call["name"],
                    # Every telemetry tool writes a one-line summary meant to be kept as evidence.
                    "summary": json.loads(reply.text)["summary"],
                }
            )

    return evidence


def investigator_node(state: IncidentState) -> IncidentState:
    # MCP tools are async; asyncio.run lets the rest of the graph stay as it is.
    return {"evidence": asyncio.run(investigate(state))}
