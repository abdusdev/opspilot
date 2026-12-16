"""Run with `python -m actions_mcp` from the mcp-servers folder."""

import os
from pathlib import Path

from env_file import load_env

from .audit import AuditStore, NotConnected
from .postgres import PostgresAuditStore
from .server import create_server
from .shop import Shop


def main() -> None:
    load_env()
    default = Path(__file__).resolve().parents[2] / "docker-compose.yml"
    db_url = os.environ.get("OPSPILOT_DB_URL")
    audit: AuditStore = PostgresAuditStore(db_url) if db_url else NotConnected()
    server = create_server(
        audit,
        Shop(Path(os.environ.get("SHOPLITE_COMPOSE_FILE", default))),
        host=os.environ.get("MCP_HOST", "127.0.0.1"),
        port=int(os.environ.get("MCP_PORT", "8003")),
    )
    server.run(transport="streamable-http")


if __name__ == "__main__":
    main()
