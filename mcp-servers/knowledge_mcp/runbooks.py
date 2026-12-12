"""Runbook search through opspilot-ai/rag/search.py, so there is one query and one embedding model."""

import asyncio
import logging
import sys
from collections.abc import Callable
from pathlib import Path

from .store import NotConnected, RunbookSection, StoreError

logger = logging.getLogger(__name__)

AI_FOLDER = Path(__file__).resolve().parents[2] / "opspilot-ai"

# search(query, k) returns rows with "source", "title", "text" and "score".
Search = Callable[[str, int], list[dict]]


def load_search() -> Search:
    """Importing rag.search loads the embedding model, so this is done once, when the server starts."""
    sys.path.append(str(AI_FOLDER))
    from rag.search import search_runbooks

    return search_runbooks


class RunbookStore(NotConnected):
    """Runbooks are read from the database. Past incidents stay not connected."""

    def __init__(self, search: Search) -> None:
        self.search = search

    async def runbook_sections(self, query: str, k: int) -> list[RunbookSection]:
        try:
            # The search is blocking code, so it runs in a thread and the server stays free.
            rows = await asyncio.to_thread(self.search, query, k)
        except Exception as error:
            logger.exception("Runbook search failed")
            raise StoreError(
                f"Runbook search failed ({type(error).__name__}). Check that the OpsPilot database is running, "
                "rag/ingest.py has filled it and OPSPILOT_DB_URL is set."
            ) from error
        return [RunbookSection(row["source"], row["title"], row["text"], float(row["score"])) for row in rows]
