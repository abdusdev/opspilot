"""actions-mcp against a made-up audit table and a made-up Docker."""

import asyncio
import json
from pathlib import Path

import pytest
from actions_mcp.audit import Approval, NotConnected
from actions_mcp.server import create_server
from actions_mcp.shop import SHOPLITE, Shop, ShopError
from mcp.server.fastmcp.exceptions import ToolError


class Audit:
    def __init__(self, approvals=None):
        self.approvals = approvals or {}
        self.entries = []

    async def approval(self, idempotency_key):
        return self.approvals.get(idempotency_key)

    async def completed(self, idempotency_key):
        for entry in self.entries:
            if entry.outcome == "changed" and entry.arguments["idempotency_key"] == idempotency_key:
                return entry.result
        return None

    async def record(self, entry):
        self.entries.append(entry)


class Docker:
    """Stands in for the docker command and remembers what it was asked to do."""

    def __init__(self, payments="v1", stopped=(), missing=(), broken=False):
        self.commands = []
        self.payments = payments
        self.stopped = stopped
        self.missing = missing
        self.broken = broken

    def __call__(self, args, env=None):
        if args[0] == "inspect":
            return json.dumps([self.container(name) for name in args[1:]])
        command = args[3:]
        if command[0] == "ps":
            return "\n".join(name for name in command[3:] if name not in self.missing)
        if self.broken:
            raise ShopError("Docker failed: no space left on device")
        self.commands.append((command, env))
        return ""

    def container(self, name):
        stopped = name in self.stopped
        return {
            "Config": {
                "Labels": {"com.docker.compose.service": name},
                "Image": f"shoplite-payments:{self.payments}" if name == "payments" else f"shoplite-{name}",
                "Env": ["DB_POOL_MAX=2", "SLOW_QUERY_ENABLED=true", "SESSION_SECRET=hush"],
            },
            "State": {
                "Status": "exited" if stopped else "running",
                "Health": {"Status": "unhealthy" if stopped else "healthy"},
                "StartedAt": "2026-12-12T10:00:00Z",
            },
        }


def approved(action, target, **config):
    return Approval("approved", action, target, **config)


def call(audit, docker, tool, arguments=None, times=1):
    """Calls one tool `times` times at once and returns the results."""

    async def run():
        server = create_server(audit, Shop(Path("compose.yml"), run=docker))
        calls = [server.call_tool(tool, arguments or {}) for _ in range(times)]
        results = await asyncio.gather(*calls)
        return [result[1] if isinstance(result, tuple) else json.loads(result[0].text) for result in results]

    results = asyncio.run(run())
    return results[0] if times == 1 else results


RESTART = {"name": "redis", "idempotency_key": "k1"}
POOL = {"service": "orders", "key": "DB_POOL_MAX", "value": 20, "idempotency_key": "k1"}


def test_offers_exactly_the_tools_in_the_contract():
    server = create_server(Audit(), Shop(Path("compose.yml")))
    tools = {tool.name: tool.inputSchema for tool in asyncio.run(server.list_tools())}
    assert set(tools) == {"get_container_status", "restart_container", "rollback_service", "set_config"}
    assert set(tools["set_config"]["required"]) == {"service", "key", "value", "idempotency_key"}
    assert tools["rollback_service"]["properties"]["name"]["enum"] == ["gateway", "orders", "payments"]
    assert tools["set_config"]["properties"]["key"]["enum"] == ["DB_POOL_MAX", "SLOW_QUERY_ENABLED"]


def test_status_covers_every_shoplite_container_without_its_settings():
    result = call(Audit(), Docker(stopped=("redis",), missing=("web",)), "get_container_status")
    assert [item["name"] for item in result["containers"]] == list(SHOPLITE)
    assert "4 of 6" in result["summary"]
    assert "web is missing" in result["summary"]
    assert "redis is exited (unhealthy)" in result["summary"]
    assert "hush" not in json.dumps(result)


@pytest.mark.parametrize(
    "tool, arguments, says",
    [
        ("restart_container", {"name": "prometheus", "idempotency_key": "k1"}, "Unknown target"),
        ("restart_container", {"name": "toxiproxy", "idempotency_key": "k1"}, "Unknown target"),
        ("rollback_service", {"name": "redis", "idempotency_key": "k1"}, "Unknown target"),
        ("set_config", {**POOL, "service": "gateway"}, "Unknown target"),
        ("set_config", {**POOL, "key": "DB_WORK_MS"}, "Unknown key"),
        ("set_config", {**POOL, "value": 9}, "from 10 to 100"),
        ("set_config", {**POOL, "value": 101}, "from 10 to 100"),
        ("set_config", {**POOL, "value": True}, "from 10 to 100"),
        ("set_config", {**POOL, "key": "SLOW_QUERY_ENABLED", "value": "off"}, "true or false"),
        ("restart_container", {"name": "redis"}, "idempotency_key"),
        ("restart_container", {"name": "redis", "idempotency_key": ""}, "idempotency_key"),
        ("delete_container", {"name": "redis"}, "Unknown tool"),
    ],
)
def test_refuses_and_logs_what_is_not_allowed(tool, arguments, says):
    audit, docker = Audit({"k1": approved("restart_container", "prometheus")}), Docker()
    with pytest.raises(ToolError, match=says):
        call(audit, docker, tool, arguments)
    assert docker.commands == []
    assert [entry.outcome for entry in audit.entries] == ["received", "refused"]


@pytest.mark.parametrize(
    "tool, arguments, approval, says",
    [
        ("restart_container", RESTART, None, "No approval"),
        ("restart_container", RESTART, Approval("rejected", "restart_container", "redis"), "not approved"),
        ("restart_container", RESTART, approved("restart_container", "orders"), "approves"),
        ("restart_container", RESTART, approved("rollback_service", "redis"), "approves"),
        ("set_config", POOL, approved("set_config", "orders"), "does not approve"),
        ("set_config", POOL, approved("set_config", "orders", key="DB_POOL_MAX", value="50"), "does not approve"),
    ],
)
def test_changes_nothing_without_an_approval_for_exactly_this(tool, arguments, approval, says):
    audit, docker = Audit({"k1": approval} if approval else {}), Docker()
    with pytest.raises(ToolError, match=says):
        call(audit, docker, tool, arguments)
    assert docker.commands == []
    assert audit.entries[-1].outcome == "refused"


def test_changes_nothing_while_the_audit_table_is_not_connected():
    docker = Docker()
    with pytest.raises(ToolError, match="cannot be checked"):
        call(NotConnected(), docker, "restart_container", RESTART)
    assert docker.commands == []


def test_changes_nothing_when_the_call_cannot_be_logged():
    class NoLog(Audit):
        async def record(self, entry):
            raise ConnectionError("audit table is down")

    docker = Docker()
    with pytest.raises(ConnectionError):
        call(NoLog({"k1": approved("restart_container", "redis")}), docker, "restart_container", RESTART)
    assert docker.commands == []


def test_one_key_changes_things_only_once():
    audit, docker = Audit({"k1": approved("restart_container", "redis")}), Docker()
    results = call(audit, docker, "restart_container", RESTART, times=3)
    assert [result["repeated"] for result in results] == [False, True, True]
    assert [command[0] for command, _ in docker.commands] == ["restart", "up"]
    assert docker.commands[0][0] == ["restart", "--no-deps", "redis"]
    assert "--no-recreate" in docker.commands[1][0]


def test_set_config_changes_one_setting_and_keeps_the_others():
    audit = Audit({"k1": approved("set_config", "orders", key="DB_POOL_MAX", value="20")})
    docker = Docker()
    result = call(audit, docker, "set_config", POOL)
    [(command, env)] = docker.commands
    assert command[0] == "up" and command[-1] == "orders"
    assert "--no-deps" in command and "--no-build" in command
    # The other fault on orders stays on, and nothing else from the container is passed along.
    assert env == {"DB_POOL_MAX": "20", "SLOW_QUERY_ENABLED": "true"}
    assert result["summary"] == "Set DB_POOL_MAX to 20 on orders; orders is running (healthy)."


def test_set_config_can_switch_the_slow_query_off():
    audit = Audit({"k1": approved("set_config", "orders", key="SLOW_QUERY_ENABLED", value="false")})
    docker = Docker()
    call(audit, docker, "set_config", {**POOL, "key": "SLOW_QUERY_ENABLED", "value": False})
    assert docker.commands[0][1] == {"DB_POOL_MAX": "2", "SLOW_QUERY_ENABLED": "false"}


def test_rollback_takes_payments_from_v2_back_to_v1():
    audit, docker = Audit({"k1": approved("rollback_service", "payments")}), Docker(payments="v2")
    result = call(audit, docker, "rollback_service", {"name": "payments", "idempotency_key": "k1"})
    [(command, env)] = docker.commands
    assert command[-1] == "payments" and env == {"PAYMENTS_VERSION": "v1"}
    assert result["summary"].startswith("Rolled payments back from v2 to v1")


@pytest.mark.parametrize("name", ["gateway", "orders", "payments"])
def test_rollback_says_when_there_is_no_earlier_version(name):
    audit, docker = Audit({"k1": approved("rollback_service", name)}), Docker(payments="v1")
    with pytest.raises(ToolError, match="no earlier version"):
        call(audit, docker, "rollback_service", {"name": name, "idempotency_key": "k1"})
    assert docker.commands == []


def test_a_failed_change_is_logged_and_can_be_tried_again():
    audit = Audit({"k1": approved("restart_container", "redis")})
    with pytest.raises(ToolError, match="no space left"):
        call(audit, Docker(broken=True), "restart_container", RESTART)
    assert audit.entries[-1].outcome == "failed"

    docker = Docker()
    assert call(audit, docker, "restart_container", RESTART)["repeated"] is False
    assert docker.commands
