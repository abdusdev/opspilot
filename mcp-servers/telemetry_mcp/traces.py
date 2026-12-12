"""get_slow_traces: how long the slowest requests took, and where the time went."""

from .backends import Backends

LOOKBACK_MINUTES = 15
# Jaeger returns the newest traces, not the slowest, so a larger batch is sorted here.
FETCH_LIMIT = 200


def _own_time(span: dict, children: list[dict]) -> int:
    """Microseconds a span spent itself, not waiting inside one of its children."""
    start, end = span["startTime"], span["startTime"] + span["duration"]
    covered, reached = 0, start
    for child in sorted(children, key=lambda child: child["startTime"]):
        child_start = max(child["startTime"], reached)
        child_end = min(child["startTime"] + child["duration"], end)
        if child_end > child_start:
            covered += child_end - child_start
            reached = child_end
    return span["duration"] - covered


def _failed(span: dict) -> bool:
    return any(
        (tag["key"] == "error" and str(tag["value"]).lower() == "true")
        or (tag["key"] == "otel.status_code" and tag["value"] == "ERROR")
        for tag in span.get("tags", [])
    )


def _is_server(span: dict) -> bool:
    """Whether the span is a service answering a call. A startup trace has none."""
    return any(tag["key"] == "span.kind" and tag["value"] == "server" for tag in span.get("tags", []))


def summarise_trace(trace: dict) -> dict:
    spans = trace["spans"]
    children: dict[str, list[dict]] = {}
    for span in spans:
        for reference in span.get("references", []):
            if reference["refType"] == "CHILD_OF":
                children.setdefault(reference["spanID"], []).append(span)

    slowest = max(spans, key=lambda span: _own_time(span, children.get(span["spanID"], [])))
    first = min(spans, key=lambda span: span["startTime"])
    total = max(span["startTime"] + span["duration"] for span in spans) - first["startTime"]
    request = min((span for span in spans if _is_server(span)), key=lambda span: span["startTime"])
    return {
        "trace_id": trace["traceID"],
        "request": request["operationName"],
        "total_ms": round(total / 1000),
        "slowest_span": {
            "service": trace["processes"][slowest["processID"]]["serviceName"],
            "operation": slowest["operationName"],
            "own_ms": round(_own_time(slowest, children.get(slowest["spanID"], [])) / 1000),
        },
        "failed": any(_failed(span) for span in spans),
    }


async def get_slow_traces(backends: Backends, service: str, limit: int, now: float) -> dict:
    found = await backends.traces(service, now - LOOKBACK_MINUTES * 60, now, FETCH_LIMIT)
    traces = [summarise_trace(trace) for trace in found if any(map(_is_server, trace.get("spans", [])))]
    traces.sort(key=lambda trace: trace["total_ms"], reverse=True)

    if not traces:
        summary = f"There are no traces through {service} in the last {LOOKBACK_MINUTES} min."
    else:
        worst = traces[0]
        span = worst["slowest_span"]
        summary = (
            f"The slowest of {len(traces)} recent traces through {service} took {worst['total_ms']} ms, "
            f"{span['own_ms']} ms of it in {span['service']} \"{span['operation']}\"."
        )
    return {"service": service, "traces": traces[:limit], "summary": summary}
