"""Unit tests for rag.search without loading sentence-transformers or a real DB."""

import importlib
import sys
from types import ModuleType, SimpleNamespace
from typing import Any, Self
from unittest.mock import patch


def _import_search_with_fakes() -> Any:
    fake_st = ModuleType("sentence_transformers")

    class FakeSentenceTransformer:
        def __init__(self, _name: str) -> None:
            pass

        def encode(self, _query: str, normalize_embeddings: bool = True) -> list[float]:
            assert normalize_embeddings is True
            return [0.1, 0.2, 0.3]

    fake_st.SentenceTransformer = FakeSentenceTransformer  # type: ignore[attr-defined]

    fake_pgvector = ModuleType("pgvector")
    fake_pgvector_psycopg = ModuleType("pgvector.psycopg")
    fake_pgvector_psycopg.register_vector = lambda _conn: None  # type: ignore[attr-defined]

    with patch.dict(
        sys.modules,
        {
            "sentence_transformers": fake_st,
            "pgvector": fake_pgvector,
            "pgvector.psycopg": fake_pgvector_psycopg,
        },
    ):
        if "rag.search" in sys.modules:
            del sys.modules["rag.search"]
        return importlib.import_module("rag.search")


class FakeCursor:
    def __init__(self, rows: list[tuple[str, str, str, float]]) -> None:
        self._rows = rows
        self.executed: list[tuple[str, tuple[Any, ...]]] = []

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *args: object) -> None:
        pass

    def execute(self, query: str, params: tuple[Any, ...]) -> None:
        self.executed.append((query, params))

    def fetchall(self) -> list[tuple[str, str, str, float]]:
        return self._rows


class FakeConnection:
    def __init__(self, rows: list[tuple[str, str, str, float]]) -> None:
        self.cursor_obj = FakeCursor(rows)

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *args: object) -> None:
        pass

    def cursor(self) -> FakeCursor:
        return self.cursor_obj


def test_search_runbooks_formats_and_preserves_ranking(monkeypatch: Any) -> None:
    search = _import_search_with_fakes()
    monkeypatch.setenv("OPSPILOT_DB_URL", "postgresql://fake")

    rows = [
        ("redis.md", "Redis timeout", "Restart redis container.", 0.92),
        ("db.md", "DB pool", "Increase DB_POOL_MAX.", 0.75),
    ]
    conn = FakeConnection(rows)

    with patch.object(search.psycopg, "connect", return_value=conn):
        results = search.search_runbooks("redis is slow", k=2)

    assert results == [
        {
            "source": "redis.md",
            "title": "Redis timeout",
            "text": "Restart redis container.",
            "score": 0.92,
        },
        {
            "source": "db.md",
            "title": "DB pool",
            "text": "Increase DB_POOL_MAX.",
            "score": 0.75,
        },
    ]
    assert isinstance(SimpleNamespace(**results[0]).score, float)
