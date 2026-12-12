"""Run with `python -m knowledge_mcp` from the mcp-servers folder."""

import os

from .server import create_server
from .store import NotConnected


def main() -> None:
    server = create_server(
        NotConnected(),
        host=os.environ.get("MCP_HOST", "127.0.0.1"),
        port=int(os.environ.get("MCP_PORT", "8002")),
    )
    server.run(transport="streamable-http")


if __name__ == "__main__":
    main()
