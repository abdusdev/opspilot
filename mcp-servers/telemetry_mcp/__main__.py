"""Run with `python -m telemetry_mcp` from the mcp-servers folder."""

import os

import httpx
from env_file import load_env

from .backends import Backends
from .server import create_server


def main() -> None:
    load_env()
    backends = Backends(
        httpx.AsyncClient(timeout=10),
        os.environ.get("PROMETHEUS_URL", "http://localhost:9090"),
        os.environ.get("LOKI_URL", "http://localhost:3100"),
        os.environ.get("JAEGER_URL", "http://localhost:16686"),
    )
    server = create_server(
        backends,
        host=os.environ.get("MCP_HOST", "127.0.0.1"),
        port=int(os.environ.get("MCP_PORT", "8001")),
    )
    server.run(transport="streamable-http")


if __name__ == "__main__":
    main()
