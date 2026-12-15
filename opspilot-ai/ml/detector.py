"""Watches the live shop and reports an incident when something is wrong.

From opspilot-ai/: python -m ml.train (once), then python -m ml.detector
When a fault is real it creates the incident in the API (POST /internal/incidents, contracts/api_endpoints.md) and
tells the AI service to investigate it (POST /detections). It prints the same body, so it also works alone.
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
# 127.0.0.1 here too, for the same reason.
API_URL = os.environ.get("OPSPILOT_API_URL", "http://127.0.0.1:4100")
AI_URL = os.environ.get("AI_URL", "http://127.0.0.1:8000")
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


def send(url: str, body: dict, method: str = "POST") -> dict:
    """One JSON call. Raises OSError (which URLError and HTTPError are) when it fails."""
    request = urllib.request.Request(
        url, data=json.dumps(body).encode(), headers={"content-type": "application/json"}, method=method
    )
    with urllib.request.urlopen(request, timeout=10) as response:
        return json.load(response)


def report(incident: dict) -> bool:
    """Creates the incident in the API and tells the AI service to investigate it. False means: try again."""
    try:
        incident_id = send(f"{API_URL}/internal/incidents", incident)["incident_id"]
    except (OSError, ValueError, KeyError) as error:
        print(f"The API did not take the incident, will try again: {error}", flush=True)
        return False
    print(f"Incident {incident_id} created", flush=True)

    try:
        send(f"{AI_URL}/detections", {"incident_id": incident_id, **incident})
    except OSError as error:
        # Nobody will investigate it, so it must not stay "detected" for ever. It is not tried again, or a down
        # AI service would make a new incident every 5 seconds.
        print(f"The AI service did not take incident {incident_id}: {error}", flush=True)
        try:
            send(f"{API_URL}/internal/incidents/{incident_id}/result", {"status": "failed", "verification": None}, "PUT")
        except OSError:
            pass  # the API went away too; there is nothing more to do
    return True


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
            incident = {"signal": signal, "ml_hint": hint}
            print("INCIDENT " + json.dumps(incident), flush=True)
            if report(incident):
                reported.add(label)
        time.sleep(max(0.0, EVERY_SECONDS - (time.monotonic() - started)))


if __name__ == "__main__":
    main()
