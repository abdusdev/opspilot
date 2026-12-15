from typing import Literal

from agents.llm import get_llm
from agents.state import IncidentState, Proposal
from pydantic import BaseModel

REMEDIATION_PROMPT = """You are the Remediation agent for OpsPilot, an incident-response assistant.
A Root Cause agent already explained what is broken, using evidence gathered earlier. Propose the
safest fix for a human to approve. Choose exactly one action: restart_container, rollback_service,
set_config, or none if no safe fix fits. The target must be one that the action allows:
{allowed}
set_config can only change orders: give the setting in key and the new value in value. The key is
DB_POOL_MAX (database pool size, 10 to 100) or SLOW_QUERY_ENABLED (true or false). Their normal
values are 20 and false. Always set the normal value, never a higher one: a pool that is too small
gets DB_POOL_MAX 20.
Your reason must cite the root cause explanation and the runbook it came from. Do not search for
more evidence, use only what is given below.

Root cause: {root_cause}
Evidence: {evidence}
"""

# What actions-mcp can really do (contracts/mcp_tools.md). Only payments has a version to go back to.
ALLOWED_TARGETS = {
    "restart_container": ["web", "gateway", "orders", "payments", "shop-db", "redis"],
    "rollback_service": ["payments"],
    "set_config": ["orders"],
}
ALLOWED_VALUES = {
    "DB_POOL_MAX": [str(size) for size in range(10, 101)],
    "SLOW_QUERY_ENABLED": ["true", "false"],
}


class ProposalOutput(BaseModel):
    action: Literal["restart_container", "rollback_service", "set_config", "none"]
    target: str
    reason: str
    risk: Literal["low", "medium", "high"]
    key: str | None = None  # set_config only
    value: str | None = None  # set_config only


def remediation_node(state: IncidentState) -> IncidentState:
    llm = get_llm().with_structured_output(ProposalOutput)
    allowed = "\n".join(f"- {action}: {', '.join(t)}" for action, t in ALLOWED_TARGETS.items())
    prompt = REMEDIATION_PROMPT.format(
        allowed=allowed, root_cause=state["root_cause"], evidence=state["evidence"]
    )
    result: ProposalOutput = llm.invoke(prompt)

    # The model can still pick a target that would be refused. Do not offer that as a fix.
    if result.action != "none" and result.target not in ALLOWED_TARGETS[result.action]:
        result.action = "none"
    if result.action == "set_config" and result.value not in ALLOWED_VALUES.get(result.key, []):
        result.action = "none"

    idempotency_key = f"incident-{state['incident_id']}:{result.action}:{result.target}"

    proposal: Proposal = {
        "action": result.action,
        "target": result.target,
        "reason": result.reason,
        "risk": result.risk,
        "idempotency_key": idempotency_key,
    }

    if result.action == "set_config":
        proposal["key"], proposal["value"] = result.key, result.value

    # With no safe fix there is nothing to approve (contracts/api_endpoints.md).
    status = "failed" if result.action == "none" else "awaiting_approval"
    return {"status": status, "proposal": proposal}
