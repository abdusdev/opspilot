"""The only code that runs Docker. It reaches the ShopLite containers and nothing else."""

import asyncio
import json
import os
import subprocess
from collections.abc import Callable
from pathlib import Path
from typing import Any

# The shop in docs/architecture.md. Toxiproxy, db-migrate and the monitoring containers are not part of it.
SHOPLITE = ("web", "gateway", "orders", "payments", "shop-db", "redis")

# docker-compose.yml fills these from the shell or .env each time a container is recreated. They are
# copied from the running container, so that changing one setting does not change another.
KEPT = {
    "orders": (
        "DB_POOL_MAX",
        "SLOW_QUERY_ENABLED",
        "DB_WORK_MS",
        "SLOW_QUERY_MS",
        "SHOP_DB_URL",
        "OTEL_EXPORTER_OTLP_ENDPOINT",
    ),
    "payments": ("REDIS_URL", "REDIS_TIMEOUT_MS", "OTEL_EXPORTER_OTLP_ENDPOINT"),
}

WAIT = ("--detach", "--no-deps", "--no-build", "--pull", "never", "--wait", "--wait-timeout", "90")


class ShopError(RuntimeError):
    """Docker could not do it. The message is shown to the agent."""


def run_docker(args: list[str], env: dict[str, str] | None = None) -> str:
    try:
        done = subprocess.run(
            ["docker", *args],
            check=False,  # the exit code is read below
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            env={**os.environ, **(env or {})},
            timeout=180,
        )
    except (OSError, subprocess.TimeoutExpired) as error:
        raise ShopError(f"Docker did not answer: {error}") from error
    if done.returncode:
        lines = done.stderr.strip().splitlines()
        raise ShopError(f"Docker failed: {lines[-1] if lines else f'exit code {done.returncode}'}")
    return done.stdout


class Shop:
    def __init__(self, compose_file: Path, run: Callable[..., str] = run_docker):
        self._compose_file = str(compose_file)
        self._run = run

    async def _docker(self, *args: str, env: dict[str, str] | None = None) -> str:
        return await asyncio.to_thread(self._run, list(args), env)

    async def _compose(self, *args: str, env: dict[str, str] | None = None) -> str:
        return await self._docker("compose", "--file", self._compose_file, *args, env=env)

    async def containers(self) -> dict[str, dict[str, Any]]:
        """The ShopLite containers that exist, by service name."""
        ids = (await self._compose("ps", "--all", "--quiet", *SHOPLITE)).split()
        if not ids:
            return {}
        found = {}
        for item in json.loads(await self._docker("inspect", *ids)):
            name = item["Config"]["Labels"]["com.docker.compose.service"]
            state = item["State"]
            found[name] = {
                "state": state["Status"],
                "health": state.get("Health", {}).get("Status"),
                "image": item["Config"]["Image"],
                "started_at": state["StartedAt"],
                # Holds secrets for some services. Never returned by a tool.
                "env": dict(line.split("=", 1) for line in item["Config"]["Env"]),
            }
        return found

    async def restart(self, name: str) -> None:
        await self._compose("restart", "--no-deps", name)
        # Waits until it is healthy again, without recreating it.
        await self._compose("up", "--no-recreate", *WAIT, name)

    async def recreate(self, service: str, environment: dict[str, str], changes: dict[str, str]) -> None:
        """Recreates one service with `changes`, keeping the other settings in `environment`."""
        kept = {key: environment[key] for key in KEPT[service] if key in environment}
        await self._compose("up", *WAIT, service, env={**kept, **changes})
