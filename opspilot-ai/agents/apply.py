import asyncio
import json
import os
import time
from datetime import UTC, datetime

from agents.investigator import investigate
from agents.llm import get_llm
from agents.state import IncidentState, Proposal
from langchain_mcp_adapters.client import MultiServerMCPClient
from pydantic import BaseModel

ACTIONS_MCP_URL = os.environ.get("ACTIONS_MCP_URL", "http://127.0.0.1:8003/mcp")
# The shop needs time to settle, and the metrics need a minute of new data to show it.
WAIT_SECONDS = int(os.environ.get("VERIFY_WAIT_SECONDS", "75"))

CHECK_PROMPT = """You are the Investigator agent for OpsPilot, an incident-response assistant.
A fix was just applied: {proposal}
Gather evidence about whether the problem is gone. Call one tool at a time. Ask each tool for the
last 1 minute only: the fix is new, and a longer window still contains the problem. Check the
service that was broken and the ones it depends on. When you have enough evidence, reply in plain text.

Triage: {triage}
"""

VERDICT_PROMPT = """You are the Verification agent for OpsPilot. A fix was applied to a broken shop.
Compare the evidence from before the fix with the evidence from after it, in the last minute.
Set fixed to true only if latency and errors are back to normal in the after evidence. If anything is
still slow or failing, set fixed to false and say what. Do not give the fix the benefit of the doubt.

Fix: {proposal}
Before the fix: {before}
After the fix: {after}
"""


class Verdict(BaseModel):
    fixed: bool
    summary: str


def tool_call(proposal: Proposal) -> dict:
    """The actions-mcp tool and arguments for a proposal (contracts/mcp_tools.md)."""
    key = proposal["idempotency_key"]
    if proposal["action"] == "set_config":
        args = {"service": proposal["target"], "key": proposal["key"], "value": proposal["value"]}
    else:
        args = {"name": proposal["target"]}
    return {"name": proposal["action"], "args": {**args, "idempotency_key": key}, "id": key, "type": "tool_call"}


async def run_fix(proposal: Proposal) -> tuple[bool, str]:
    """Asks actions-mcp to do it. It refuses unless the API has recorded the approval."""
    client = MultiServerMCPClient({"actions": {"url": ACTIONS_MCP_URL, "transport": "streamable_http"}})
    tools = {tool.name: tool for tool in await client.get_tools()}
    reply = await tools[proposal["action"]].ainvoke(tool_call(proposal))
    if reply.status == "error":
        return False, f"The fix did not run: {reply.text}"
    return True, json.loads(reply.text)["summary"]


def apply_node(state: IncidentState) -> IncidentState:
    proposal = state["proposal"]
    ran, done = asyncio.run(run_fix(proposal))
    if not ran:
        status, summary = "failed", done
    else:
        time.sleep(WAIT_SECONDS)
        after = asyncio.run(investigate(state, CHECK_PROMPT))
        prompt = VERDICT_PROMPT.format(proposal=proposal, before=state["evidence"], after=after)
        verdict: Verdict = get_llm().with_structured_output(Verdict).invoke(prompt)
        status = "resolved" if verdict.fixed else "fix_ineffective"
        summary = f"{done} {verdict.summary}"

    checked_at = datetime.now(UTC).isoformat(timespec="seconds")
    return {"status": status, "verification": {"checked_at": checked_at, "summary": summary}}
