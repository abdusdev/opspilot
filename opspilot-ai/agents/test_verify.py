"""Unit tests for agents.verify with fake metrics and detector."""

from typing import Any

import pandas as pd
from agents.verify import check_fix


def _row(rps: float = 10.0, err: float = 0.01, p95_s: float = 0.045) -> pd.DataFrame:
    return pd.DataFrame(
        [
            {
                "gateway_requests_per_sec": rps,
                "gateway_error_rate": err,
                "gateway_p95_seconds": p95_s,
            }
        ]
    )


def test_verify_two_of_three_healthy_is_resolved() -> None:
    results: list[tuple[int, str, dict[str, Any]]] = []
    sleeps: list[float] = []
    # detect returns True for unhealthy, False for healthy
    outcomes = iter([pd.Series([True]), pd.Series([False]), pd.Series([False])])

    status = check_fix(
        1,
        result_fn=lambda iid, st, ver: results.append((iid, st, ver)),
        sleep_fn=sleeps.append,
        read_row_fn=lambda: _row(),
        detect_fn=lambda _r, _i, _c: next(outcomes),
        load_model_fn=lambda: (None, {}),
    )

    assert status == "resolved"
    assert sleeps == [60, 10, 10]
    assert results[0][1] == "resolved"
    assert "p95 45 ms" in results[0][2]["summary"]


def test_verify_one_of_three_healthy_is_fix_ineffective() -> None:
    results: list[tuple[int, str, dict[str, Any]]] = []
    outcomes = iter([pd.Series([False]), pd.Series([True]), pd.Series([True])])

    status = check_fix(
        2,
        result_fn=lambda iid, st, ver: results.append((iid, st, ver)),
        sleep_fn=lambda _s: None,
        read_row_fn=lambda: _row(err=0.25, p95_s=1.2),
        detect_fn=lambda _r, _i, _c: next(outcomes),
        load_model_fn=lambda: (None, {}),
    )

    assert status == "fix_ineffective"
    assert results[0][1] == "fix_ineffective"


def test_verify_no_traffic_is_failed() -> None:
    results: list[tuple[int, str, dict[str, Any]]] = []
    outcomes = iter([pd.Series([False]), pd.Series([False]), pd.Series([False])])

    status = check_fix(
        3,
        result_fn=lambda iid, st, ver: results.append((iid, st, ver)),
        sleep_fn=lambda _s: None,
        read_row_fn=lambda: _row(rps=0.2),
        detect_fn=lambda _r, _i, _c: next(outcomes),
        load_model_fn=lambda: (None, {}),
    )

    assert status == "failed"
    assert results[0][1] == "failed"
    assert "No traffic" in results[0][2]["summary"]
