"""The MCP server: the tools of contracts/mcp_tools.md, over Streamable HTTP."""

import time
from collections.abc import Callable
from typing import Annotated, Any, Literal

from mcp.server.fastmcp import FastMCP
from pydantic import Field

from . import logs, metrics, traces
from .backends import Backends

Service = Literal["gateway", "orders", "payments"]
Level = Literal["", "debug", "info", "warn", "error"]
Minutes = Annotated[int, Field(ge=1, le=60, description="How far back to look, 1 to 60 minutes")]
Limit = Annotated[int, Field(ge=1, le=10, description="How many traces, 1 to 10")]
Text = Annotated[str, Field(max_length=200, description="Case-sensitive text the line must contain")]

# What each service calls, as built in shoplite/.
DEPENDENCIES = {
    "gateway": ["orders", "shop-db"],
    "orders": ["payments", "shop-db"],
    "payments": ["redis"],
}


def create_server(
    backends: Backends,
    now: Callable[[], float] = time.time,
    host: str = "127.0.0.1",
    port: int = 8001,
) -> FastMCP:
    mcp = FastMCP("telemetry-mcp", host=host, port=port)

    @mcp.tool()
    async def list_services() -> dict[str, Any]:
        """The ShopLite services and what each one depends on."""
        parts = [f"{name} calls {' and '.join(calls)}" for name, calls in DEPENDENCIES.items()]
        return {
            "services": [{"name": name, "depends_on": calls} for name, calls in DEPENDENCIES.items()],
            "summary": "; ".join(parts) + ".",
        }

    @mcp.tool()
    async def get_latency(service: Service, minutes: Minutes) -> dict[str, Any]:
        """p50 and p95 request latency now and 30 minutes ago, and since when it has been high."""
        return await metrics.get_latency(backends, service, minutes, now())

    @mcp.tool()
    async def get_error_rate(service: Service, minutes: Minutes) -> dict[str, Any]:
        """Share of failed requests now and 30 minutes ago, and the top 3 status codes."""
        return await metrics.get_error_rate(backends, service, minutes, now())

    @mcp.tool()
    async def get_db_pool(service: Service) -> dict[str, Any]:
        """Database connections in use, the most allowed, and requests waiting for one."""
        return await metrics.get_db_pool(backends, service, now())

    @mcp.tool()
    async def get_redis_latency(minutes: Minutes) -> dict[str, Any]:
        """p95 latency of Redis commands now and 30 minutes ago, and how many failed."""
        return await metrics.get_redis_latency(backends, minutes, now())

    @mcp.tool()
    async def search_logs(
        service: Service, minutes: Minutes, level: Level = "", text: Text = ""
    ) -> dict[str, Any]:
        """Count matching log lines, with the 3 commonest messages and 5 samples with trace IDs."""
        return await logs.search_logs(backends, service, level, text, minutes, now())

    @mcp.tool()
    async def get_slow_traces(service: Service, limit: Limit) -> dict[str, Any]:
        """The slowest recent requests through a service: total time and where it was spent."""
        return await traces.get_slow_traces(backends, service, limit, now())

    return mcp
