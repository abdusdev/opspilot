"""The `actions_audit` table: the API adds the approval, actions-mcp adds a line for every call.

contracts/api_endpoints.md names the table but not its columns, and the API is not built. So there is no
database code yet: the code that uses the table has to implement AuditStore.
"""

import json
import logging
from dataclasses import asdict, dataclass
from typing import Any, Protocol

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
