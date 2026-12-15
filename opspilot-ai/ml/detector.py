"""Watches the live shop and reports an incident when something is wrong.

From opspilot-ai/: python -m ml.train (once), then python -m ml.detector
It prints the body of POST /internal/incidents (contracts/api_endpoints.md). Nothing receives it yet.
"""

import json
import math
import os
import sys
import time
import urllib.parse
import urllib.request
from datetime import UTC, datetime
from pathlib import Path

import pandas as pd
from ml.predict import check_table, detect, load_models

# The queries that made the training data, so that live numbers mean the same thing.
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "chaos"))
from export import feature_queries

# 127.0.0.1, not localhost: on Windows each new connection to "localhost" can take 2 seconds.
PROMETHEUS_URL = os.environ.get("PROMETHEUS_URL", "http://127.0.0.1:9090")
EVERY_SECONDS = 5
SAME_IN_A_ROW = 6  # 30 seconds, so that one bad moment is not an incident
SERVICE_OF = {"redis-latency": "payments", "db-pool": "orders", "slow-query": "orders", "bad-deploy": "payments"}


def read_row() -> pd.DataFrame:
    """One row of live metrics, with the columns of the training data."""
    row = {}
    for name, query in feature_queries().items():
        url = f"{PROMETHEUS_URL}/api/v1/query?{urllib.parse.urlencode({'query': query})}"
        with urllib.request.urlopen(url, timeout=10) as response:
            result = json.load(response)["data"]["result"]
        value = float(result[0]["value"][1]) if result else 0.0
        row[name] = value if math.isfinite(value) else 0.0  # as chaos/export.py does
    return pd.DataFrame([row])


def main() -> None:
    iso, forest, config = load_models()
    streak, last_label, window_start = 0, "", ""
    reported: set[str] = set()  # faults already reported since the shop was last healthy

    while True:
        started = time.monotonic()
        row = read_row()
        values = check_table(row, config["features"])
        bad = bool(detect(row, iso, config).iloc[0])
        score = float(-iso.score_samples(values)[0])
        now = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")

        chances = forest.predict_proba(values)[0]
        label = str(forest.classes_[chances.argmax()]) if bad else ""
        # Count how long the same answer has held. A new fault can start while another alarm is on.
        streak = streak + 1 if bad and label == last_label else int(bad)
        last_label = label
        if streak == 1:
            window_start = now
        if not bad:
            reported.clear()  # a healthy row ends the incident
        print(f"{now} score {score:.2f} {'ANOMALY ' + label if bad else 'ok'}", flush=True)

        # "normal" is not a fault to report: wait until the classifier names one it knows.
        if streak >= SAME_IN_A_ROW and label != "normal" and label not in reported:
            signal = {"service": SERVICE_OF[label], "anomaly_score": round(score, 2), "window_start": window_start}
            hint = {"label": label, "probability": round(float(chances.max()), 2)}
            print("INCIDENT " + json.dumps({"signal": signal, "ml_hint": hint}), flush=True)
            reported.add(label)
        time.sleep(max(0.0, EVERY_SECONDS - (time.monotonic() - started)))


if __name__ == "__main__":
    main()
