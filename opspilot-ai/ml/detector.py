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
BAD_IN_A_ROW = 6  # 30 seconds, so that one bad moment is not an incident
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
    bad_in_a_row, reported, window_start = 0, False, ""

    while True:
        started = time.monotonic()
        row = read_row()
        values = check_table(row, config["features"])
        bad = bool(detect(row, iso, config).iloc[0])
        score = float(-iso.score_samples(values)[0])
        now = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")

        bad_in_a_row = bad_in_a_row + 1 if bad else 0
        window_start = (window_start or now) if bad else ""
        reported = reported and bad  # a healthy row ends the incident
        print(f"{now} score {score:.2f} {'ANOMALY' if bad else 'ok'}", flush=True)

        if bad_in_a_row >= BAD_IN_A_ROW and not reported:
            chances = forest.predict_proba(values)[0]
            label = str(forest.classes_[chances.argmax()])
            if label != "normal":  # wait until the classifier sees a fault it knows
                signal = {"service": SERVICE_OF[label], "anomaly_score": round(score, 2), "window_start": window_start}
                hint = {"label": label, "probability": round(float(chances.max()), 2)}
                print("INCIDENT " + json.dumps({"signal": signal, "ml_hint": hint}), flush=True)
                reported = True
        time.sleep(max(0.0, EVERY_SECONDS - (time.monotonic() - started)))


if __name__ == "__main__":
    main()
