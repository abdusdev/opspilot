"""Run with `python -m knowledge_mcp` from the mcp-servers folder."""

import logging
import os

from env_file import load_env

from .runbooks import RunbookStore, load_search
from .server import create_server
from .store import KnowledgeStore, NotConnected

logger = logging.getLogger(__name__)


def build_store() -> KnowledgeStore:
    try:
        return RunbookStore(load_search())
    except (ImportError, OSError) as error:  # a missing package, or the embedding model cannot be loaded
        logger.warning("Runbook search is off: %s", error)
        return NotConnected()


def main() -> None:
    load_env()
    server = create_server(
        build_store(),
        host=os.environ.get("MCP_HOST", "127.0.0.1"),
        port=int(os.environ.get("MCP_PORT", "8002")),
    )
    server.run(transport="streamable-http")


if __name__ == "__main__":
    main()
