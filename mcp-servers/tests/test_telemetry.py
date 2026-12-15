"""telemetry-mcp against made-up Prometheus, Loki and Jaeger answers."""

import asyncio
import json

import httpx
import pytest
from mcp.server.fastmcp.exceptions import ToolError
from telemetry_mcp.backends import Backends
from telemetry_mcp.logs import log_query
from telemetry_mcp.metrics import rising_since
from telemetry_mcp.server import create_server

NOW = 1_800_000_000.0


def vector(*series):
    result = [{"metric": labels, "value": [NOW, str(value)]} for labels, value in series]
    return {"status": "success", "data": {"resultType": "vector", "result": result}}


def matrix(*points):
    result = [{"metric": {}, "values": [[at, str(value)] for at, value in points]}] if points else []
    return {"status": "success", "data": {"resultType": "matrix", "result": result}}


def call(answer, tool, arguments=None):
    """Runs one tool. `answer` gets the request and returns the backend's JSON."""

    async def run():
        transport = httpx.MockTransport(lambda request: httpx.Response(200, json=answer(request)))
        async with httpx.AsyncClient(transport=transport) as http:
            backends = Backends(http, "http://prom", "http://loki", "http://jaeger")
            server = create_server(backends, now=lambda: NOW)
            result = await server.call_tool(tool, arguments or {})
            return result[1] if isinstance(result, tuple) else json.loads(result[0].text)

    return asyncio.run(run())


def nothing(request):
    if request.url.host == "jaeger":
        return {"data": []}
    return matrix() if request.url.path.endswith("query_range") else vector()


def test_offers_exactly_the_tools_in_the_contract():
    server = create_server(Backends(None, "", "", ""))
    tools = {tool.name: tool.inputSchema for tool in asyncio.run(server.list_tools())}
    assert set(tools) == {
        "list_services",
        "get_latency",
        "get_error_rate",
        "get_db_pool",
        "get_redis_latency",
        "search_logs",
        "get_slow_traces",
    }
    assert tools["get_latency"]["properties"]["minutes"]["maximum"] == 60
    assert tools["get_slow_traces"]["properties"]["limit"]["maximum"] == 10


@pytest.mark.parametrize(
    "tool, arguments",
    [
        ("get_latency", {"service": "redis", "minutes": 5}),
        ("get_latency", {"service": "orders", "minutes": 61}),
        ("get_slow_traces", {"service": "orders", "limit": 11}),
    ],
)
def test_refuses_inputs_outside_the_contract(tool, arguments):
    with pytest.raises(ToolError):
        call(nothing, tool, arguments)


def test_says_which_tool_did_not_answer():
    def down(request):
        raise httpx.ConnectError("connection refused")

    with pytest.raises(ToolError, match="Prometheus did not answer"):
        call(down, "get_db_pool", {"service": "orders"})


@pytest.mark.parametrize(
    "tool, arguments, says",
    [
        ("get_latency", {"service": "orders", "minutes": 5}, "no requests"),
        ("get_error_rate", {"service": "orders", "minutes": 5}, "no requests"),
        ("get_db_pool", {"service": "orders"}, "no database pool metrics"),
        ("get_db_pool", {"service": "payments"}, "no database connection pool"),
        ("get_redis_latency", {"minutes": 5}, "no Redis commands"),
        ("search_logs", {"service": "orders", "minutes": 5}, "0 log lines"),
        ("get_slow_traces", {"service": "orders", "limit": 3}, "no traces"),
    ],
)
def test_says_so_when_there_is_no_data(tool, arguments, says):
    assert says in call(nothing, tool, arguments)["summary"]


def test_latency_reports_both_windows_and_when_it_went_up():
    def answer(request):
        query, at = request.url.params["query"], request.url.params
        assert 'job="payments"' in query and 'route!="/health"' in query
        if request.url.path.endswith("query_range"):
            return matrix((NOW - 180, 0.03), (NOW - 120, 4.0), (NOW - 60, 4.5), (NOW, 4.8))
        earlier = float(at["time"]) < NOW
        return vector(({}, 0.03 if earlier else 4.8))

    result = call(answer, "get_latency", {"service": "payments", "minutes": 5})
    assert result["now"]["p95_ms"] == 4800
    assert result["30_min_ago"]["p95_ms"] == 30
    assert result["rising_since"] == "2027-01-15T07:58:00Z"


def test_latency_that_has_come_down_again_is_not_rising():
    points = [(NOW - 120, 4.0), (NOW - 60, 4.0), (NOW, 0.02)]
    assert rising_since(points, 0.03, NOW) is None


def test_error_rate_counts_server_errors_and_callers_who_gave_up():
    counts = vector(({"status": "201"}, 80), ({"status": "502"}, 15), ({"status": "499"}, 5), ({"status": "402"}, 0))
    result = call(lambda request: counts, "get_error_rate", {"service": "gateway", "minutes": 5})
    assert result["now"]["errors"] == 20
    assert result["now"]["error_rate_percent"] == 20.0
    assert [code["status"] for code in result["now"]["top_status_codes"]] == ["201", "502", "499"]


def test_db_pool():
    def answer(request):
        query = request.url.params["query"]
        values = {"max_over_time": 31, "db_pool_in_use": 2, "db_pool_max": 2, "db_pool_waiting": 14}
        return vector(({}, next(value for name, value in values.items() if query.startswith(name))))

    result = call(answer, "get_db_pool", {"service": "orders"})
    assert (result["in_use"], result["max"], result["waiting"], result["peak_waiting_5_min"]) == (2, 2, 14, 31)


def test_search_logs_groups_messages_that_differ_only_in_numbers():
    lines = [
        json.dumps({"level": "error", "message": f"Redis timeout while charging order {n}", "trace_id": "a" * 32})
        for n in range(8)
    ]

    def answer(request):
        if request.url.path.endswith("query_range"):
            values = [[str(int((NOW - n) * 1e9)), line] for n, line in enumerate(lines)]
            return {"data": {"result": [{"stream": {}, "values": values}]}}
        return vector(({}, len(lines)))

    result = call(answer, "search_logs", {"service": "payments", "minutes": 5, "level": "error"})
    assert result["count"] == 8
    assert result["top_messages"] == [{"message": "Redis timeout while charging order N", "count": 8}]
    assert len(result["samples"]) == 5
    assert result["samples"][0]["trace_id"] == "a" * 32


def test_search_logs_summary_quotes_the_reason_behind_a_commoner_request_line():
    messages = ["POST /charges 500"] * 3 + ["Charge failed in payments v2: order 82566"] * 2
    lines = [json.dumps({"level": "error", "message": message}) for message in messages]

    def answer(request):
        if request.url.path.endswith("query_range"):
            values = [[str(int((NOW - n) * 1e9)), line] for n, line in enumerate(lines)]
            return {"data": {"result": [{"stream": {}, "values": values}]}}
        return vector(({}, len(lines)))

    result = call(answer, "search_logs", {"service": "payments", "minutes": 5, "level": "error"})
    assert '"Charge failed in payments v2: order N" (2x)' in result["summary"]


def test_searched_text_cannot_change_the_log_query():
    query = log_query("orders", "", '"} | drop everything')
    assert query == '{service_name="orders"} |= "\\"} | drop everything"'


def test_slow_traces_name_the_span_where_the_time_went():
    def span(span_id, process, operation, start, duration, parent=None, kind="server"):
        references = [{"refType": "CHILD_OF", "spanID": parent}] if parent else []
        return {
            "spanID": span_id,
            "processID": process,
            "operationName": operation,
            "startTime": start,
            "duration": duration,
            "references": references,
            "tags": [{"key": "span.kind", "value": kind}],
        }

    def trace(trace_id, redis_us):
        return {
            "traceID": trace_id,
            "processes": {"p1": {"serviceName": "orders"}, "p2": {"serviceName": "payments"}},
            "spans": [
                span("1", "p1", "POST /orders", 0, redis_us + 20_000),
                span("2", "p2", "POST /charges", 5_000, redis_us + 10_000, parent="1"),
                span("3", "p2", "redis-set", 10_000, redis_us, parent="2", kind="client"),
            ],
        }

    # Slower than every request, but it is the service starting, not a request.
    startup = {
        "traceID": "startup",
        "processes": {"p1": {"serviceName": "orders"}},
        "spans": [span("1", "p1", "Create Nest App", 0, 9_000_000, kind="internal")],
    }
    found = {"data": [startup, trace("fast", 1_000), trace("slow", 4_800_000)]}
    result = call(lambda request: found, "get_slow_traces", {"service": "orders", "limit": 1})
    assert [item["trace_id"] for item in result["traces"]] == ["slow"]
    assert result["traces"][0]["total_ms"] == 4820
    assert result["traces"][0]["slowest_span"] == {"service": "payments", "operation": "redis-set", "own_ms": 4800}
