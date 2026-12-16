"""Postgres-backed AuditStore reading from the OpsPilot `actions_audit` table."""

import asyncio
import json
from collections.abc import Callable
from typing import Any

import psycopg

from .audit import Approval, Entry


class PostgresAuditStore:
    """Reads approvals and writes audit rows in OpsPilot's `actions_audit` table."""

    def __init__(
        self,
        db_url: str,
        connect: Callable[..., Any] = psycopg.connect,
    ) -> None:
        self._db_url = db_url
        self._connect = connect

    def _approval_sync(self, idempotency_key: str) -> Approval | None:
        with self._connect(self._db_url, connect_timeout=5) as conn, conn.cursor() as cur:
            cur.execute(
                """
                SELECT decision, action, target, key, value
                FROM actions_audit
                WHERE idempotency_key = %s AND decision IS NOT NULL
                ORDER BY audit_id DESC
                LIMIT 1
                """,
                (idempotency_key,),
            )
            row = cur.fetchone()
        if row is None:
            return None
        return Approval(
            decision=row[0],
            action=row[1],
            target=row[2],
            key=row[3],
            value=row[4],
        )

    async def approval(self, idempotency_key: str) -> Approval | None:
        return await asyncio.to_thread(self._approval_sync, idempotency_key)

    def _completed_sync(self, idempotency_key: str) -> dict[str, Any] | None:
        with self._connect(self._db_url, connect_timeout=5) as conn, conn.cursor() as cur:
            cur.execute(
                """
                SELECT result
                FROM actions_audit
                WHERE idempotency_key = %s AND outcome = 'changed'
                ORDER BY audit_id DESC
                LIMIT 1
                """,
                (idempotency_key,),
            )
            row = cur.fetchone()
        if row is None:
            return None
        return row[0]

    async def completed(self, idempotency_key: str) -> dict[str, Any] | None:
        return await asyncio.to_thread(self._completed_sync, idempotency_key)

    def _record_sync(self, entry: Entry) -> None:
        idempotency_key = entry.arguments.get("idempotency_key")
        arguments_json = json.dumps(entry.arguments, default=str)
        result_json = (
            json.dumps(entry.result, default=str) if entry.result is not None else None
        )
        with self._connect(self._db_url, connect_timeout=5) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO actions_audit
                        (idempotency_key, tool, arguments, outcome, detail, result)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    """,
                    (
                        idempotency_key,
                        entry.tool,
                        arguments_json,
                        entry.outcome,
                        entry.detail,
                        result_json,
                    ),
                )
            conn.commit()

    async def record(self, entry: Entry) -> None:
        await asyncio.to_thread(self._record_sync, entry)
