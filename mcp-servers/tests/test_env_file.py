import os

import pytest
from actions_mcp import __main__ as actions
from actions_mcp.postgres import PostgresAuditStore
from env_file import load_env


def test_reads_the_file_but_the_terminal_wins(tmp_path, monkeypatch: pytest.MonkeyPatch) -> None:
    path = tmp_path / ".env"
    path.write_text("FROM_FILE=file\nALREADY_SET=file\n", encoding="utf-8")
    monkeypatch.delenv("FROM_FILE", raising=False)
    monkeypatch.setenv("ALREADY_SET", "terminal")

    load_env(path)

    assert (os.environ["FROM_FILE"], os.environ["ALREADY_SET"]) == ("file", "terminal")
    monkeypatch.delenv("FROM_FILE")


def test_actions_mcp_uses_the_database_named_in_the_file(monkeypatch: pytest.MonkeyPatch) -> None:
    stores = []

    class FakeServer:
        def run(self, transport: str) -> None:
            pass

    monkeypatch.delenv("OPSPILOT_DB_URL", raising=False)
    monkeypatch.setattr(actions, "load_env", lambda: monkeypatch.setenv("OPSPILOT_DB_URL", "postgresql://from-file"))
    monkeypatch.setattr(actions, "create_server", lambda store, *args, **kwargs: stores.append(store) or FakeServer())

    actions.main()

    assert isinstance(stores[0], PostgresAuditStore)
