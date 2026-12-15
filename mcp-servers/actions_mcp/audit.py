"""The `actions_audit` table: the API adds the approval, actions-mcp adds a line for every call.

The columns are in contracts/api_endpoints.md. PostgresAudit reads and writes them; NotConnected is what
runs when there is no database, and it refuses every change.
"""

import asyncio
import json
import logging
from dataclasses import asdict, dataclass
from typing import Any, Protocol

import psycopg
from psycopg.types.json import Jsonb

logger = logging.getLogger("actions_mcp.audit")


class AuditError(RuntimeError):
    """The audit table could not be used. The message is shown to the agent."""


@dataclass(frozen=True)
class Approval:
    """A person's decision about one proposed action."""

    decision: str  # "approved" or "rejected", as in POST /incidents/:id/decision
    action: str  # proposal.action
    target: str  # proposal.target
    # set_config only. A call is refused unless both match what was approved.
    key: str | None = None
    value: str | None = None


@dataclass(frozen=True)
class Entry:
    """One line of the log."""

    tool: str
    arguments: dict[str, Any]
    outcome: str  # "received", then "answered", "refused" or "failed"; "changed" when ShopLite was changed
    detail: str = ""
    result: dict[str, Any] | None = None


class AuditStore(Protocol):
    async def approval(self, idempotency_key: str) -> Approval | None:
        """The decision saved under this key, or None."""

    async def completed(self, idempotency_key: str) -> dict[str, Any] | None:
        """The result of the "changed" entry with this key, or None."""

    async def record(self, entry: Entry) -> None:
        """Adds a line to the log."""


class PostgresAudit:
    """The table in the OpsPilot database, which the API creates when it starts."""

    def __init__(self, url: str) -> None:
        self.url = url

    def _run_now(self, sql: str, values: tuple) -> list[tuple]:
        with psycopg.connect(self.url) as connection:
            cursor = connection.execute(sql, values)
            return cursor.fetchall() if cursor.description else []

    async def _run(self, sql: str, values: tuple) -> list[tuple]:
        # One short connection per call, in a thread so the server stays free. psycopg's async mode does not
        # work on Windows' default event loop.
        try:
            return await asyncio.to_thread(self._run_now, sql, values)
        except psycopg.Error as error:
            raise AuditError(f"The actions_audit table could not be used ({type(error).__name__}).") from error

    async def approval(self, idempotency_key: str) -> Approval | None:
        rows = await self._run(
            "SELECT decision, action, target, key, value FROM actions_audit "
            "WHERE idempotency_key = %s AND decision IS NOT NULL ORDER BY audit_id DESC LIMIT 1",
            (idempotency_key,),
        )
        return Approval(*rows[0]) if rows else None

    async def completed(self, idempotency_key: str) -> dict[str, Any] | None:
        rows = await self._run(
            "SELECT result FROM actions_audit WHERE idempotency_key = %s AND outcome = 'changed' "
            "ORDER BY audit_id LIMIT 1",
            (idempotency_key,),
        )
        return rows[0][0] if rows else None

    async def record(self, entry: Entry) -> None:
        def as_json(value: Any) -> Jsonb:
            return Jsonb(value, dumps=lambda item: json.dumps(item, default=str))

        await self._run(
            "INSERT INTO actions_audit (idempotency_key, tool, arguments, outcome, detail, result) "
            "VALUES (%s, %s, %s, %s, %s, %s)",
            (
                entry.arguments.get("idempotency_key"),
                entry.tool,
                as_json(entry.arguments),
                entry.outcome,
                entry.detail,
                None if entry.result is None else as_json(entry.result),
            ),
        )


class NotConnected:
    """No approvals can be read, so nothing is ever changed. Calls are logged to stderr."""

    async def approval(self, idempotency_key: str) -> Approval | None:
        raise AuditError(
            "Nothing was changed: approvals cannot be checked yet. The actions_audit table has no agreed columns "
            "and the API that writes approvals is not built."
        )

    async def completed(self, idempotency_key: str) -> dict[str, Any] | None:
        return None

    async def record(self, entry: Entry) -> None:
        logger.info(json.dumps(asdict(entry), default=str))
