"""The MCP server: the knowledge tools of contracts/mcp_tools.md, over Streamable HTTP."""

from typing import Annotated, Any

from mcp.server.fastmcp import FastMCP
from pydantic import Field

from .store import KnowledgeStore

Query = Annotated[str, Field(min_length=1, max_length=500, description="What to look for, in plain words")]
K = Annotated[int, Field(ge=1, le=5, description="How many results, 1 to 5")]

# Sections are about 300 words. This only stops an oversized one from being dumped on the agent.
MAX_TEXT = 2500


def _one_line(text: str, limit: int = 100) -> str:
    line = " ".join(text.split())
    return line if len(line) <= limit else f"{line[: limit - 3]}..."


def create_server(store: KnowledgeStore, host: str = "127.0.0.1", port: int = 8002) -> FastMCP:
    mcp = FastMCP("knowledge-mcp", host=host, port=port)

    @mcp.tool()
    async def search_runbooks(query: Query, k: K) -> dict[str, Any]:
        """The runbook sections closest to the query, each with its similarity score."""
        found = (await store.runbook_sections(query, k))[:k]
        if found:
            best = found[0]
            summary = (
                f'Closest runbook section to "{_one_line(query)}": {best.runbook}, "{best.heading}" '
                f"(similarity {best.similarity:.2f}); {len(found)} returned."
            )
        else:
            summary = f'No runbook section found for "{_one_line(query)}".'
        return {
            "sections": [
                {
                    "runbook": section.runbook,
                    "heading": section.heading,
                    "text": section.text[:MAX_TEXT],
                    "similarity": round(section.similarity, 3),
                }
                for section in found
            ],
            "summary": _one_line(summary, 300),
        }

    @mcp.tool()
    async def search_past_incidents(query: Query, k: K) -> dict[str, Any]:
        """Resolved incidents like the query, each with its root cause and the fix that worked."""
        incidents = await store.resolved_incidents(query, k)
        # Only a fix that worked is worth repeating.
        found = [incident for incident in incidents if incident.status == "resolved"][:k]
        if found:
            best = found[0]
            summary = (
                f"Closest resolved incident: {best.incident_id} ({best.service}), root cause {best.component}, "
                f"fixed by {best.action}({best.target}); {len(found)} returned."
            )
        else:
            summary = f'No resolved incident found for "{_one_line(query)}".'
        return {
            "incidents": [
                {
                    "incident_id": incident.incident_id,
                    "service": incident.service,
                    "root_cause": {
                        "component": incident.component,
                        "explanation": incident.explanation[:MAX_TEXT],
                    },
                    "fix": {"action": incident.action, "target": incident.target},
                }
                for incident in found
            ],
            "summary": _one_line(summary, 300),
        }

    return mcp
