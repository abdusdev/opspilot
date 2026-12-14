"""Turn the recorded runs into one CSV file for training.

For every label in chaos/labels/ this reads the same time span from Prometheus and
writes one row per slice: what the shop measured, and which fault was on.

Usage: python chaos/export.py [--step 10]
"""

import argparse
import csv
import json
import math
import urllib.parse
import urllib.request
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path

PROMETHEUS = "http://127.0.0.1:9090/api/v1/query_range"
CHAOS_DIR = Path(__file__).resolve().parent
OUTPUT = CHAOS_DIR / "data" / "dataset.csv"

WINDOW = 30  # seconds summarised in one row
SEARCH = 900  # how far around a fault to look for the start and end of the load
MARGIN = 15  # skip slices this close to a switch; a fault takes a few seconds to start or clear

SERVICES = ("gateway", "orders", "payments")
POOL_SERVICES = ("gateway", "orders")


def feature_queries():
    """Column name -> PromQL. The database pool limit and memory are left out on purpose:
    they show that a fault script ran, not what the fault does."""
    w = f"[{WINDOW}s]"
    queries = {}
    for service in SERVICES:
        # Health checks are not customer traffic.
        match = f'job="{service}",route!="/health"'
        count = f"sum(rate(http_request_duration_seconds_count{{{match}}}{w}))"
        failed = (
            f'sum(rate(http_request_duration_seconds_count{{{match},status!~"2..|3.."}}{w}))'
        )
        total = f"sum(rate(http_request_duration_seconds_sum{{{match}}}{w}))"
        buckets = f"sum by (le) (rate(http_request_duration_seconds_bucket{{{match}}}{w}))"
        queries[f"{service}_requests_per_sec"] = count
        queries[f"{service}_error_rate"] = f"({failed} or {count} * 0) / {count}"
        queries[f"{service}_avg_seconds"] = f"{total} / {count}"
        queries[f"{service}_p95_seconds"] = f"histogram_quantile(0.95, {buckets})"
    for service in POOL_SERVICES:
        for name in ("in_use", "waiting"):
            queries[f"{service}_db_pool_{name}"] = f'avg_over_time(db_pool_{name}{{job="{service}"}}{w})'
    queries["redis_avg_seconds"] = (
        f"sum(rate(redis_command_duration_seconds_sum{w}))"
        f" / sum(rate(redis_command_duration_seconds_count{w}))"
    )
    for service in SERVICES:
        queries[f"{service}_cpu"] = f'sum(rate(process_cpu_seconds_total{{job="{service}"}}{w}))'
    return queries


def query_range(query, start, end, step):
    """Returns {unix second: value} for a query that gives one series."""
    body = urllib.parse.urlencode({"query": query, "start": start, "end": end, "step": step})
    with urllib.request.urlopen(PROMETHEUS, data=body.encode(), timeout=30) as response:
        result = json.load(response)["data"]["result"]
    if not result:
        return {}
    return {int(float(t)): float(v) for t, v in result[0]["values"]}


def unix(timestamp):
    return int(datetime.fromisoformat(timestamp).timestamp())


def load_span(fault_start, fault_end, step):
    """When k6 was sending orders around this fault. The gateway is never restarted by a
    fault, so a gap in its checkouts means the load was not running."""
    query = 'sum(rate(http_request_duration_seconds_count{job="gateway",route="/checkout"}[15s]))'
    begin = (fault_start - SEARCH) // step * step
    rates = query_range(query, begin, fault_end + SEARCH, step)
    busy = {t for t, rate in rates.items() if rate > 0}
    inside = [t for t in busy if fault_start <= t <= fault_end]
    if not inside:
        return None
    first, last = min(inside), max(inside)
    while first - step in busy:
        first -= step
    while last + step in busy:
        last += step
    return first, last


def answer_for(slice_end, fault_start, fault_end, fault):
    """The label of one slice, or None for a slice that mixes two states."""
    slice_start = slice_end - WINDOW
    if slice_end <= fault_start - MARGIN:
        return "normal"
    if slice_start >= fault_start and slice_end <= fault_end - MARGIN:
        return fault
    if slice_start >= fault_end + MARGIN:
        return "normal"
    return None


def rows_for(label, step):
    fault_start, fault_end = unix(label["start_time"]), unix(label["end_time"])
    span = load_span(fault_start, fault_end, step)
    if span is None:
        return []
    first, last = span[0] + WINDOW, span[1] - MARGIN
    first = math.ceil(first / step) * step
    columns = {
        name: query_range(query, first, last, step) for name, query in feature_queries().items()
    }
    rows = []
    for t in range(first, last + 1, step):
        answer = answer_for(t, fault_start, fault_end, label["fault"])
        if answer is None:
            continue
        row = {"run_id": label["run_id"], "time": datetime.fromtimestamp(t, UTC).isoformat()}
        for name, values in columns.items():
            value = values.get(t, 0.0)
            row[name] = round(value, 5) if math.isfinite(value) else 0.0
        row["answer"] = answer
        rows.append(row)
    return rows


def main():
    parser = argparse.ArgumentParser(description="Export the recorded runs to CSV.")
    parser.add_argument("--step", type=int, default=10, help="seconds between slices (default 10)")
    step = parser.parse_args().step

    labels = sorted((CHAOS_DIR / "labels").glob("*.json"))
    if not labels:
        raise SystemExit("No labels in chaos/labels/. Run chaos/run.sh first.")

    rows = []
    for path in labels:
        found = rows_for(json.loads(path.read_text(encoding="utf-8")), step)
        print(f"{path.stem}: {len(found)} rows")
        rows.extend(found)
    if not rows:
        raise SystemExit("Prometheus has no data for these runs.")

    OUTPUT.parent.mkdir(exist_ok=True)
    with OUTPUT.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    answers = ", ".join(f"{name} {count}" for name, count in sorted(Counter(r["answer"] for r in rows).items()))
    print(f"Wrote {len(rows)} rows x {len(rows[0])} columns to {OUTPUT} ({answers})")


if __name__ == "__main__":
    main()
