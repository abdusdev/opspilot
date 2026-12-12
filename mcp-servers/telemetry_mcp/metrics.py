"""Tools that read Prometheus: latency, errors, database pool and Redis."""

from datetime import datetime, timezone

from .backends import Backends

# "Now" is compared with the same window this long ago.
EARLIER_SECONDS = 30 * 60
HISTORY_SECONDS = 60 * 60

# gateway is the only one without a database of its own tables, but it does have a pool.
SERVICES_WITH_POOL = ("gateway", "orders")


def _requests(metric: str, service: str) -> str:
    # Health checks run every few seconds and would hide what real requests do.
    return f'{metric}{{job="{service}",route!="/health"}}'


def _quantile(quantile: float, selector: str, minutes: int) -> str:
    return f"histogram_quantile({quantile}, sum by (le) (rate({selector}[{minutes}m])))"


def _ms(seconds: float | None) -> int | None:
    return None if seconds is None else round(seconds * 1000)


def _iso(at: float) -> str:
    return datetime.fromtimestamp(at, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _text_ms(value: int | None) -> str:
    return "no data" if value is None else f"{value} ms"


async def _single(backends: Backends, query: str, at: float) -> float | None:
    series = await backends.metric(query, at)
    return series[0][1] if series else None


def rising_since(points: list[tuple[float, float]], earlier: float | None, now: float) -> float | None:
    """When the current high stretch began, or None if the latest value is not high.

    "High" is at least twice the earlier value and 100 ms above it. Without an earlier value,
    the lowest quarter of the history stands in for it.
    """
    if not points or points[-1][0] < now - 120:
        return None
    if earlier is None:
        earlier = sorted(value for _, value in points)[len(points) // 4]
    threshold = max(earlier * 2, earlier + 0.1)
    start = None
    for at, value in reversed(points):
        if value <= threshold:
            break
        start = at
    return start


async def get_latency(backends: Backends, service: str, minutes: int, now: float) -> dict:
    buckets = _requests("http_request_duration_seconds_bucket", service)

    async def at(moment: float) -> dict:
        return {
            "p50_ms": _ms(await _single(backends, _quantile(0.5, buckets, minutes), moment)),
            "p95_ms": _ms(await _single(backends, _quantile(0.95, buckets, minutes), moment)),
        }

    current = await at(now)
    earlier = await at(now - EARLIER_SECONDS)
    history = await backends.metric_range(_quantile(0.95, buckets, 1), now - HISTORY_SECONDS, now, 60)
    earlier_seconds = None if earlier["p95_ms"] is None else earlier["p95_ms"] / 1000
    started = rising_since(history, earlier_seconds, now)

    if current["p95_ms"] is None:
        summary = f"{service} answered no requests in the last {minutes} min."
    else:
        summary = (
            f"{service} p95 latency is {current['p95_ms']} ms over the last {minutes} min; "
            f"30 min earlier it was {_text_ms(earlier['p95_ms'])}."
        )
        if started is not None:
            summary += f" High since {_iso(started)}."
    return {
        "service": service,
        "window_minutes": minutes,
        "now": current,
        "30_min_ago": earlier,
        "rising_since": None if started is None else _iso(started),
        "summary": summary,
    }


async def _requests_by_status(backends: Backends, service: str, minutes: int, at: float) -> dict[str, int]:
    count = _requests("http_request_duration_seconds_count", service)
    series = await backends.metric(f"sum by (status) (increase({count}[{minutes}m]))", at)
    counts = {labels["status"]: round(value) for labels, value in series}
    return {status: requests for status, requests in counts.items() if requests > 0}


def _error_window(counts: dict[str, int]) -> dict:
    total = sum(counts.values())
    # 499 means the caller gave up waiting, which is a failed request too.
    errors = sum(count for status, count in counts.items() if status.startswith("5") or status == "499")
    top = sorted(counts.items(), key=lambda item: item[1], reverse=True)[:3]
    return {
        "requests": total,
        "errors": errors,
        "error_rate_percent": round(100 * errors / total, 1) if total else None,
        "top_status_codes": [{"status": status, "requests": count} for status, count in top],
    }


async def get_error_rate(backends: Backends, service: str, minutes: int, now: float) -> dict:
    current = _error_window(await _requests_by_status(backends, service, minutes, now))
    earlier = _error_window(await _requests_by_status(backends, service, minutes, now - EARLIER_SECONDS))
    if not current["requests"]:
        summary = f"{service} answered no requests in the last {minutes} min."
    else:
        before = (
            "no requests"
            if earlier["error_rate_percent"] is None
            else f"{earlier['error_rate_percent']}%"
        )
        summary = (
            f"{service} failed {current['errors']} of {current['requests']} requests "
            f"({current['error_rate_percent']}%) in the last {minutes} min; 30 min earlier: {before}."
        )
    return {
        "service": service,
        "window_minutes": minutes,
        "now": current,
        "30_min_ago": earlier,
        "summary": summary,
    }


async def get_db_pool(backends: Backends, service: str, now: float) -> dict:
    if service not in SERVICES_WITH_POOL:
        return {"service": service, "summary": f"{service} has no database connection pool."}

    async def read(query: str) -> int | None:
        value = await _single(backends, query, now)
        return None if value is None else round(value)

    selector = f'{{job="{service}"}}'
    in_use = await read(f"db_pool_in_use{selector}")
    maximum = await read(f"db_pool_max{selector}")
    waiting = await read(f"db_pool_waiting{selector}")
    peak = await read(f"max_over_time(db_pool_waiting{selector}[5m])")
    if in_use is None or maximum is None or waiting is None:
        summary = f"There are no database pool metrics for {service}."
    else:
        summary = (
            f"{service} is using {in_use} of {maximum} database connections with {waiting} requests waiting "
            f"(most waiting in the last 5 min: {peak})."
        )
    return {
        "service": service,
        "in_use": in_use,
        "max": maximum,
        "waiting": waiting,
        "peak_waiting_5_min": peak,
        "summary": summary,
    }


async def get_redis_latency(backends: Backends, minutes: int, now: float) -> dict:
    query = _quantile(0.95, "redis_command_duration_seconds_bucket", minutes)
    current = _ms(await _single(backends, query, now))
    earlier = _ms(await _single(backends, query, now - EARLIER_SECONDS))
    failed = await _single(
        backends,
        f'sum(increase(redis_command_duration_seconds_count{{outcome="error"}}[{minutes}m]))',
        now,
    )
    failures = round(failed or 0)
    if current is None:
        summary = f"payments sent no Redis commands in the last {minutes} min."
    else:
        summary = (
            f"Redis p95 latency is {current} ms over the last {minutes} min, with {failures} failed commands; "
            f"30 min earlier it was {_text_ms(earlier)}."
        )
    return {
        "window_minutes": minutes,
        "p95_ms_now": current,
        "p95_ms_30_min_ago": earlier,
        "failed_commands": failures,
        "summary": summary,
    }
