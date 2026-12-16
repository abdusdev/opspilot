"""Run an approved fix by calling actions-mcp."""

import asyncio
import os
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

ACTIONS_MCP_URL = os.environ.get("ACTIONS_MCP_URL", "http://127.0.0.1:8003/mcp")


def tool_call(proposal: dict[str, Any], idempotency_key: str) -> tuple[str, dict[str, Any]]:
    """Map a proposal dict to the matching actions-mcp tool name and arguments."""
    action = proposal["action"]
    target = proposal["target"]
    if action == "restart_container":
        return "restart_container", {"name": target, "idempotency_key": idempotency_key}
    if action == "rollback_service":
        return "rollback_service", {"name": target, "idempotency_key": idempotency_key}
    if action == "set_config":
        return "set_config", {
            "service": target,
            "key": proposal["key"],
            "value": proposal["value"],
            "idempotency_key": idempotency_key,
        }
    raise ValueError(f"Unknown action: {action}")


async def _call_mcp_async(tool_name: str, args: dict[str, Any]) -> Any:
    from langchain_mcp_adapters.client import MultiServerMCPClient

    client = MultiServerMCPClient(
        {"actions": {"url": ACTIONS_MCP_URL, "transport": "streamable_http"}}
    )
    tools = await client.get_tools()
    for tool in tools:
        if tool.name == tool_name:
            return await tool.ainvoke(args)
    raise RuntimeError(f"Tool {tool_name} not found on actions-mcp")


def _call_mcp(tool_name: str, args: dict[str, Any]) -> Any:
    return asyncio.run(_call_mcp_async(tool_name, args))


def run_fix(
    incident_id: int,
    proposal: dict[str, Any],
    idempotency_key: str,
    *,
    step_fn: Callable[[int, str, str], None],
    result_fn: Callable[[int, str, dict[str, Any] | None], None],
    call_tool: Callable[[str, dict[str, Any]], Any] = _call_mcp,
) -> bool:
    """Execute the approved proposal via actions-mcp. Returns True if it succeeded."""
    action = proposal["action"]
    target = proposal["target"]
    step_fn(incident_id, "remediation", f"Running {action} on {target}")
    try:
        tool_name, args = tool_call(proposal, idempotency_key)
        call_tool(tool_name, args)
    except Exception as error:  # noqa: BLE001
        reason = str(error) or type(error).__name__
        step_fn(incident_id, "remediation", f"Fix failed: {reason}")
        result_fn(
            incident_id,
            "failed",
            {"checked_at": datetime.now(UTC).isoformat(), "summary": reason},
        )
        return False

    step_fn(incident_id, "remediation", f"Applied {action} on {target}")
    return True
