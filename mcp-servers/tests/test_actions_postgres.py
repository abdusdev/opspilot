"""PostgresAuditStore against a fake database connection."""

import asyncio
import json
from typing import Any, Self

from actions_mcp.audit import Approval, Entry
from actions_mcp.postgres import PostgresAuditStore


class FakeCursor:
    def __init__(self, row: tuple[Any, ...] | None = None) -> None:
        self.row = row
        self.executed: list[tuple[str, tuple[Any, ...]]] = []

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *args: object) -> None:
        pass

    def execute(self, query: str, params: tuple[Any, ...]) -> None:
        self.executed.append((query, params))

    def fetchone(self) -> tuple[Any, ...] | None:
        return self.row


class FakeConnection:
    def __init__(self, row: tuple[Any, ...] | None = None) -> None:
        self.cursor_obj = FakeCursor(row=row)
        self.committed = False

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *args: object) -> None:
        pass

    def cursor(self) -> FakeCursor:
        return self.cursor_obj

    def commit(self) -> None:
        self.committed = True


def test_approval_found() -> None:
    conn = FakeConnection(row=("approved", "restart_container", "redis", None, None))
    store = PostgresAuditStore("postgresql://fake", connect=lambda *_, **__: conn)

    result = asyncio.run(store.approval("key-1"))

    assert result == Approval(
        decision="approved",
        action="restart_container",
        target="redis",
        key=None,
        value=None,
    )
    assert conn.cursor_obj.executed[0][1] == ("key-1",)


def test_approval_missing() -> None:
    conn = FakeConnection(row=None)
    store = PostgresAuditStore("postgresql://fake", connect=lambda *_, **__: conn)

    result = asyncio.run(store.approval("missing-key"))

    assert result is None


def test_approval_rejected() -> None:
    conn = FakeConnection(
        row=("rejected", "set_config", "orders", "DB_POOL_MAX", "20")
    )
    store = PostgresAuditStore("postgresql://fake", connect=lambda *_, **__: conn)

    result = asyncio.run(store.approval("key-2"))

    assert result == Approval(
        decision="rejected",
        action="set_config",
        target="orders",
        key="DB_POOL_MAX",
        value="20",
    )


def test_completed_found_and_missing() -> None:
    expected = {"status": "restarted", "target": "redis"}
    conn_found = FakeConnection(row=(expected,))
    store_found = PostgresAuditStore("postgresql://fake", connect=lambda *_, **__: conn_found)

    assert asyncio.run(store_found.completed("key-1")) == expected

    conn_missing = FakeConnection(row=None)
    store_missing = PostgresAuditStore(
        "postgresql://fake", connect=lambda *_, **__: conn_missing
    )

    assert asyncio.run(store_missing.completed("key-1")) is None


def test_record_inserts_row_and_commits() -> None:
    conn = FakeConnection()
    store = PostgresAuditStore("postgresql://fake", connect=lambda *_, **__: conn)
    entry = Entry(
        tool="restart_container",
        arguments={"target": "redis", "idempotency_key": "key-1"},
        outcome="changed",
        detail="restarted redis",
        result={"ok": True},
    )

    asyncio.run(store.record(entry))

    assert conn.committed is True
    assert len(conn.cursor_obj.executed) == 1
    _, params = conn.cursor_obj.executed[0]
    assert params == (
        "key-1",
        "restart_container",
        json.dumps({"target": "redis", "idempotency_key": "key-1"}),
        "changed",
        "restarted redis",
        json.dumps({"ok": True}),
    )


def test_record_without_idempotency_key_or_result() -> None:
    conn = FakeConnection()
    store = PostgresAuditStore("postgresql://fake", connect=lambda *_, **__: conn)
    entry = Entry(
        tool="get_container_status",
        arguments={"target": "redis"},
        outcome="answered",
    )

    asyncio.run(store.record(entry))

    assert conn.committed is True
    _, params = conn.cursor_obj.executed[0]
    assert params == (
        None,
        "get_container_status",
        json.dumps({"target": "redis"}),
        "answered",
        "",
        None,
    )
