"""The MCP server: the action tools of contracts/mcp_tools.md, over Streamable HTTP.

A change happens only if the target is allowed and `actions_audit` holds an approval for exactly that
change. Every call is logged, including the refused ones.
"""

import asyncio
import logging
from collections.abc import Awaitable, Callable
from typing import Annotated, Any

from mcp.server.fastmcp import FastMCP
from mcp.server.fastmcp.exceptions import ToolError
from pydantic import Field, ValidationError

from .audit import AuditStore, Entry
from .shop import SHOPLITE, Shop, ShopError

logger = logging.getLogger("actions_mcp")

ROLLBACK = ("gateway", "orders", "payments")
# The service that reads each setting.
CONFIG = {"orders": ("DB_POOL_MAX", "SLOW_QUERY_ENABLED")}
# payments is the only service built in versions: v2 is the bad release, v1 the one before it.
PREVIOUS_VERSION = {"payments": {"v2": "v1"}}


class Refused(Exception):
    """The call is not allowed. Nothing was changed."""


def _choice(description: str, choices: tuple[str, ...]) -> Any:
    # The choices are listed for the agent but checked in the tool, so that a refusal is logged with its reason.
    return Field(description=description, json_schema_extra={"enum": list(choices)})


Container = Annotated[str, _choice("A ShopLite container", SHOPLITE)]
Service = Annotated[str, _choice("The service to roll back", ROLLBACK)]
ConfigService = Annotated[str, _choice("The service to configure", tuple(CONFIG))]
Key = Annotated[str, _choice("The setting", CONFIG["orders"])]
Value = Annotated[int | bool | str, Field(description="DB_POOL_MAX: 10 to 100. SLOW_QUERY_ENABLED: true or false")]
IdempotencyKey = Annotated[
    str, Field(min_length=1, max_length=200, description="The proposal's idempotency_key, as approved")
]


def config_value(key: str, value: int | bool | str) -> str:
    """The value as the container's environment holds it, or Refused if it is not allowed."""
    text = str(value).strip().lower()
    if key == "DB_POOL_MAX":
        if text.isdecimal() and 10 <= int(text) <= 100:
            return str(int(text))
        raise Refused(f"DB_POOL_MAX must be a whole number from 10 to 100, not {value!r}.")
    if text in ("true", "false"):
        return text
    raise Refused(f"SLOW_QUERY_ENABLED must be true or false, not {value!r}.")


class ActionsMCP(FastMCP):
    """FastMCP that logs every call, also the ones rejected before reaching a tool."""

    def __init__(self, store: AuditStore, **settings: Any):
        self.store = store
        super().__init__("actions-mcp", **settings)

    async def call_tool(self, name: str, arguments: dict[str, Any]) -> Any:
        # If this cannot be written, the call stops here: nothing is changed without a log.
        await self.store.record(Entry(name, arguments, "received"))
        try:
            result = await super().call_tool(name, arguments)
        except ToolError as error:
            cause = error.__cause__
            refused = cause is None or isinstance(cause, (Refused, ValidationError))
            await self.store.record(Entry(name, arguments, "refused" if refused else "failed", str(error)))
            raise
        await self.store.record(Entry(name, arguments, "answered"))
        return result


def create_server(store: AuditStore, shop: Shop, host: str = "127.0.0.1", port: int = 8003) -> FastMCP:
    mcp = ActionsMCP(store, host=host, port=port)
    # One change at a time, so that two calls with one key cannot both run.
    lock = asyncio.Lock()

    async def change(
        tool: str,
        arguments: dict[str, Any],
        target: str,
        run: Callable[[], Awaitable[str]],
        key: str | None = None,
        value: str | None = None,
    ) -> dict[str, Any]:
        """Runs `run` once, if this exact change was approved. `run` says what it did."""
        idempotency_key = arguments["idempotency_key"]
        async with lock:
            approval = await store.approval(idempotency_key)
            if approval is None:
                raise Refused(f"No approval is recorded for {idempotency_key!r}.")
            if approval.decision != "approved":
                raise Refused(f"The action of {idempotency_key!r} was not approved.")
            if (approval.action, approval.target) != (tool, target):
                raise Refused(
                    f"{idempotency_key!r} approves {approval.action}({approval.target}), not {tool}({target})."
                )
            if key is not None:
                approved = None if approval.value is None else config_value(key, approval.value)
                if (approval.key, approved) != (key, value):
                    raise Refused(f"{idempotency_key!r} does not approve setting {key} to {value}.")
            earlier = await store.completed(idempotency_key)
            if earlier is not None:
                summary = f"Already done under this key, not repeated. {earlier['summary']}"
                return {**earlier, "repeated": True, "summary": summary}

            done = await run()
            try:
                container = (await shop.containers()).get(target, {})
            except ShopError:
                container = {"state": "unknown"}  # The change itself worked.
            state, health = container.get("state", "missing"), container.get("health")
            result = {
                "action": tool,
                "target": target,
                "state": state,
                "health": health,
                "repeated": False,
                "summary": f"{done}; {target} is {state} ({health or 'no health check'}).",
            }
            try:
                await store.record(Entry(tool, arguments, "changed", result=result))
            except Exception:
                # The change has happened, so the agent must not be told it failed.
                logger.exception("Could not log a change: %s %s", tool, arguments)
                result["summary"] += " The change could NOT be written to the audit log."
            return result

    async def existing(service: str) -> dict[str, Any]:
        container = (await shop.containers()).get(service)
        if container is None:
            raise Refused(f"{service} has no container. Start the shop with `docker compose up -d` first.")
        return container

    @mcp.tool()
    async def get_container_status() -> dict[str, Any]:
        """State and health of every ShopLite container. Changes nothing and needs no approval."""
        found = await shop.containers()
        containers = []
        for name in SHOPLITE:
            item = found.get(name, {})
            containers.append(
                {
                    "name": name,
                    "state": item.get("state", "missing"),
                    "health": item.get("health"),
                    "image": item.get("image"),
                    "started_at": item.get("started_at"),
                }
            )
        bad = [
            f"{item['name']} is {item['state']}" + (f" ({item['health']})" if item["health"] else "")
            for item in containers
            if item["state"] != "running" or item["health"] not in (None, "healthy")
        ]
        good = len(containers) - len(bad)
        summary = f"{good} of {len(containers)} ShopLite containers are running and healthy"
        return {"containers": containers, "summary": f"{summary}; {', '.join(bad)}." if bad else f"{summary}."}

    @mcp.tool()
    async def restart_container(name: Container, idempotency_key: IdempotencyKey) -> dict[str, Any]:
        """Restart one ShopLite container. Needs an approval for this exact action."""
        if name not in SHOPLITE:
            raise Refused(f"Unknown target {name!r}. Allowed: {', '.join(SHOPLITE)}.")

        async def run() -> str:
            await existing(name)
            await shop.restart(name)
            return f"Restarted {name}"

        arguments = {"name": name, "idempotency_key": idempotency_key}
        return await change("restart_container", arguments, name, run)

    @mcp.tool()
    async def rollback_service(name: Service, idempotency_key: IdempotencyKey) -> dict[str, Any]:
        """Put a service back on its previous version. Needs an approval for this exact action."""
        if name not in ROLLBACK:
            raise Refused(f"Unknown target {name!r}. Allowed: {', '.join(ROLLBACK)}.")

        async def run() -> str:
            versions = PREVIOUS_VERSION.get(name)
            if versions is None:
                raise Refused(f"{name} has no earlier version to go back to: only payments is built in versions.")
            container = await existing(name)
            current = container["image"].rpartition(":")[2]
            previous = versions.get(current)
            if previous is None:
                raise Refused(f"{name} runs {current}, which has no earlier version to go back to.")
            await shop.recreate(name, container["env"], {"PAYMENTS_VERSION": previous})
            return f"Rolled {name} back from {current} to {previous}"

        arguments = {"name": name, "idempotency_key": idempotency_key}
        return await change("rollback_service", arguments, name, run)

    @mcp.tool()
    async def set_config(
        service: ConfigService, key: Key, value: Value, idempotency_key: IdempotencyKey
    ) -> dict[str, Any]:
        """Change one setting, which recreates the service. Needs an approval for this exact value."""
        if service not in CONFIG:
            raise Refused(f"Unknown target {service!r}. Only {', '.join(CONFIG)} has settings.")
        if key not in CONFIG[service]:
            raise Refused(f"Unknown key {key!r}. Allowed: {', '.join(CONFIG[service])}.")
        wanted = config_value(key, value)

        async def run() -> str:
            container = await existing(service)
            await shop.recreate(service, container["env"], {key: wanted})
            return f"Set {key} to {wanted} on {service}"

        arguments = {"service": service, "key": key, "value": value, "idempotency_key": idempotency_key}
        return await change("set_config", arguments, service, run, key, wanted)

    return mcp
