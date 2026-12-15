"""search_logs: counts, the commonest messages and a few sample lines. Never a raw dump."""

import json
import re
from collections import Counter

from .backends import Backends

FETCH_LIMIT = 1000
SAMPLES = 5
MAX_MESSAGE = 300


def log_query(service: str, level: str, text: str) -> str:
    query = f'{{service_name="{service}"}}'
    if text:
        # A quoted string, so whatever is searched for cannot change the query.
        query += f" |= {json.dumps(text, ensure_ascii=False)}"
    if level:
        query += f' | json | level="{level}"'
    return query


def _parse(line: str) -> dict:
    try:
        parsed = json.loads(line)
    except ValueError:
        parsed = None
    if not isinstance(parsed, dict):
        parsed = {"message": line}
    return {
        "time": parsed.get("timestamp"),
        "level": parsed.get("level"),
        "message": str(parsed.get("message", ""))[:MAX_MESSAGE],
        "trace_id": parsed.get("trace_id"),
    }


def _shape(message: str) -> str:
    """The message with ids and numbers removed, so "order 12" and "order 13" count together."""
    # A number glued to a letter is part of a name, such as the release "v2", and stays.
    return re.sub(r"(?<![A-Za-z0-9])\d+", "N", message)


async def search_logs(
    backends: Backends, service: str, level: str, text: str, minutes: int, now: float
) -> dict:
    query = log_query(service, level, text)
    count = await backends.log_count(query, minutes, now)
    lines = await backends.log_lines(query, now - minutes * 60, now, FETCH_LIMIT)
    entries = [_parse(line) for line in lines]
    count = max(count, len(entries))
    common = Counter(_shape(entry["message"]) for entry in entries).most_common(3)

    wanted = " ".join(part for part in (level, "log lines") if part)
    if text:
        wanted += f' containing "{text}"'
    summary = f"{count} {wanted} in {service} in the last {minutes} min."
    if common:
        # All of them: the commonest is often a plain request line, and the reason comes after it.
        quoted = ", ".join(f'"{message}" ({number}x)' for message, number in common)
        summary += f" Most common: {quoted}."
    if count > len(entries):
        summary += f" Common messages and samples come from the newest {len(entries)}."
    return {
        "service": service,
        "window_minutes": minutes,
        "count": count,
        "top_messages": [{"message": message, "count": number} for message, number in common],
        "samples": entries[:SAMPLES],
        "summary": summary,
    }
