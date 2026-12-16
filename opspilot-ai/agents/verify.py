"""Verify that an applied fix worked using live metrics and the ML detector."""

import time
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

from ml.detector import load_model, read_row
from ml.predict import detect


def _summarize(rows: list[Any]) -> str:
    """Format gateway error rate and p95 latency from the collected metric rows."""
    last = rows[-1].iloc[0]
    err = float(last.get("gateway_error_rate", 0.0))
    p95 = float(last.get("gateway_p95_ms", 0.0))
    return f"gateway error rate {err:.2%}, p95 {p95:.0f} ms"


def check_fix(
    incident_id: int,
    *,
    result_fn: Callable[[int, str, dict[str, Any]], None],
    sleep_fn: Callable[[float], None] = time.sleep,
    read_row_fn: Callable[[], Any] = read_row,
    detect_fn: Callable[[Any, Any, dict[str, Any]], Any] = detect,
    load_model_fn: Callable[[], tuple[Any, dict[str, Any]]] = load_model,
) -> str:
    """Wait 60s, take 3 readings 10s apart, and report resolved/fix_ineffective/failed."""
    sleep_fn(60)
    iso, config = load_model_fn()

    rows = []
    healthy = 0
    for idx in range(3):
        if idx > 0:
            sleep_fn(10)
        row = read_row_fn()
        rows.append(row)
        unhealthy = bool(detect_fn(row, iso, config).iloc[0])
        if not unhealthy:
            healthy += 1

    rps = float(rows[-1].iloc[0].get("gateway_requests_per_sec", 0.0))
    if rps < 1.0:
        status = "failed"
        summary = f"No traffic (gateway_requests_per_sec={rps:.2f}); {_summarize(rows)}"
    elif healthy >= 2:
        status = "resolved"
        summary = f"{healthy}/3 readings healthy; {_summarize(rows)}"
    else:
        status = "fix_ineffective"
        summary = f"{healthy}/3 readings healthy; {_summarize(rows)}"

    result_fn(
        incident_id,
        status,
        {"checked_at": datetime.now(UTC).isoformat(), "summary": summary},
    )
    return status
