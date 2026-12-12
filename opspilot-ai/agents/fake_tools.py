# Hard-coded fake tools for the Redis-timeout scenario (contracts/scenarios.md #1).
# Same names, inputs and output shapes as telemetry-mcp in contracts/mcp_tools.md.
# Swapped for the real MCP tools in a later phase.


def get_latency(service: str, minutes: int) -> dict:
    return {
        "service": service,
        "p50_ms_now": 420,
        "p95_ms_now": 4950,
        "p50_ms_before": 55,
        "p95_ms_before": 180,
        "minute_started_rising": 14,
    }


def get_redis_latency(minutes: int) -> dict:
    return {
        "p95_ms_now": 5120,
        "p95_ms_before": 12,
    }


def search_logs(service: str, level: str, text: str, minutes: int) -> dict:
    return {
        "count": 340,
        "top_messages": [
            "Redis timeout after 5000ms",
            "Connection to redis:6379 timed out",
            "Payment hold: waiting on redis GET",
        ],
        "samples": [
            {"trace_id": "a1b2c3", "line": "Redis timeout after 5000ms on key cart:8841"},
            {"trace_id": "d4e5f6", "line": "Redis timeout after 5000ms on key cart:1123"},
            {"trace_id": "g7h8i9", "line": "Redis timeout after 5000ms on key session:552"},
            {"trace_id": "j1k2l3", "line": "Redis timeout after 5000ms on key cart:9012"},
            {"trace_id": "m4n5o6", "line": "Redis timeout after 5000ms on key cart:3345"},
        ],
    }


def get_slow_traces(service: str, limit: int) -> dict:
    traces = [
        {"trace_id": "a1b2c3", "total_ms": 4820, "slowest_span": "redis GET cart:8841"},
        {"trace_id": "d4e5f6", "total_ms": 4790, "slowest_span": "redis GET cart:1123"},
        {"trace_id": "g7h8i9", "total_ms": 4810, "slowest_span": "redis GET session:552"},
    ]
    return {"traces": traces[:limit]}
