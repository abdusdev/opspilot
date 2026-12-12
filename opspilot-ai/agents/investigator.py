from agents.fake_tools import (
    get_latency,
    get_redis_latency,
    get_slow_traces,
    search_logs,
)
from agents.llm import get_llm
from agents.state import Evidence, IncidentState
from langchain_core.messages import HumanMessage, SystemMessage, ToolMessage

INVESTIGATOR_PROMPT = """You are the Investigator agent for OpsPilot, an incident-response assistant.
A Triage agent already decided which service is affected, how severe it is, and what kind of
problem this looks like. Use the tools you have to gather concrete evidence before you answer.
Call one tool at a time, look at what it returns, then decide if you need another tool. Once you
have enough evidence to explain what is wrong, reply in plain text instead of calling a tool.

Triage: {triage}
"""

TOOLS = [get_latency, get_redis_latency, search_logs, get_slow_traces]
TOOLS_BY_NAME = {tool.__name__: tool for tool in TOOLS}
MAX_TOOL_CALLS = 8


def investigator_node(state: IncidentState) -> IncidentState:
    llm = get_llm().bind_tools(TOOLS)
    messages = [
        SystemMessage(INVESTIGATOR_PROMPT.format(triage=state["triage"])),
        HumanMessage("Investigate this incident."),
    ]

    evidence: list[Evidence] = []
    calls_made = 0

    while calls_made < MAX_TOOL_CALLS:
        response = llm.invoke(messages)
        messages.append(response)

        if not response.tool_calls:
            break

        for call in response.tool_calls:
            if calls_made >= MAX_TOOL_CALLS:
                break

            tool_fn = TOOLS_BY_NAME[call["name"]]
            result = tool_fn(**call["args"])

            evidence.append(
                {
                    "id": f"E{len(evidence) + 1}",
                    "tool": call["name"],
                    "summary": str(result),
                }
            )
            messages.append(ToolMessage(content=str(result), tool_call_id=call["id"]))
            calls_made += 1

    return {"evidence": evidence}
