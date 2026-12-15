"""Breaks the shop one way at a time, lets the agents investigate, and scores their answers.

Run from the repository root (on Windows use Git Bash):  python evals/run_evals.py [scenario ...]
"""

import json
import os
import secrets
import shutil
import subprocess
import sys
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "opspilot-ai"))

from agents.graph import graph

FAULT_SECONDS = int(os.environ.get("FAULT_SECONDS", "150"))  # fault on before the agents look
CALM_SECONDS = int(os.environ.get("CALM_SECONDS", "330"))  # longer than the 5 minutes they look back
# Checkouts per second. db-pool needs about 14 or more, and a laptop gets slow near the default of 20.
LOAD_RATE = os.environ.get("LOAD_RATE", "15")


def sh(*command: str, **env: str) -> None:
    subprocess.run(command, cwd=ROOT, env={**os.environ, **env}, check=True, capture_output=True)


def chaos(script: str, state: str) -> None:
    sh(shutil.which("bash"), f"chaos/{script}.sh", state)


def ask_agents(number: int) -> dict:
    start = datetime.now(UTC) - timedelta(minutes=2)
    # The alert says nothing about the cause, so the agents cannot copy the answer from it.
    state = {
        "incident_id": number,
        "status": "detected",
        "signal": {"service": "gateway", "anomaly_score": 0.9, "window_start": f"{start:%Y-%m-%dT%H:%M:%SZ}"},
        "ml_hint": {"label": "unknown", "probability": 0.5},
    }
    # The graph stops at the approval question. Nothing is approved, so nothing is changed.
    return graph.invoke(state, {"configurable": {"thread_id": f"eval-{number}"}})


def record(name: str, result: dict) -> None:
    """Keeps what the agents saw and answered, to find out why a run went wrong."""
    folder = Path(__file__).parent / "recorded"
    folder.mkdir(exist_ok=True)
    kept = {key: value for key, value in result.items() if key != "__interrupt__"}
    (folder / f"{name}.json").write_text(json.dumps(kept, indent=2) + "\n", encoding="utf-8")


def score(expected: dict, result: dict) -> tuple[bool, bool, str]:
    """(root cause right, fix right, what the agents answered)"""
    if expected.get("expected") == "no_incident":
        right = result["status"] == "no_incident"
        return right, right, result["status"]
    cause = result.get("root_cause") or {}
    proposal = result.get("proposal") or {}
    text = f"{cause.get('component', '')} {cause.get('explanation', '')}".lower()
    cause_right = bool(cause) and all(word in text for word in expected["words"])
    fix_right = (proposal.get("action"), proposal.get("target")) == (expected["action"], expected["target"])
    answer = f"{cause.get('component', 'no cause')} -> {proposal.get('action')}({proposal.get('target')})"
    return cause_right, fix_right, answer


def main(wanted: list[str]) -> None:
    scenarios = yaml.safe_load((Path(__file__).parent / "scenarios.yaml").read_text(encoding="utf-8"))
    scenarios = [s for s in scenarios if not wanted or s["name"] in wanted]
    token = secrets.token_hex(16)  # a throwaway token for the shop's load-test sign-in
    load_env = {"LOAD_TEST_ENABLED": "true", "LOAD_TEST_TOKEN": token, "LOAD_RATE": LOAD_RATE}
    rows = []
    sh("docker", "compose", "up", "-d", "--no-deps", "--wait", "gateway", **load_env)
    try:
        sh("docker", "compose", "run", "-d", "--rm", "--name", "eval-load", "k6", LOAD_DURATION="60m", **load_env)
        time.sleep(15)
        sh("docker", "exec", "eval-load", "true")  # fails here if the load test did not start
        for number, scenario in enumerate(scenarios, 1):
            print(f"{scenario['name']}: waiting", flush=True)
            # Also before the first one: the shop is slow while the load starts.
            time.sleep(CALM_SECONDS)
            if scenario["script"]:
                chaos(scenario["script"], "on")
            try:
                time.sleep(FAULT_SECONDS)
                started = time.time()
                result = ask_agents(number)
                record(scenario["name"], result)
                cause, fix, answer = score(scenario, result)
            finally:
                if scenario["script"]:
                    chaos(scenario["script"], "off")
            rows.append(f"| {scenario['name']} | {cause} | {fix} | {time.time() - started:.0f} s | {answer} |")
            print(rows[-1], flush=True)
    finally:
        subprocess.run(["docker", "rm", "-f", "eval-load"], capture_output=True, check=False)
        sh("docker", "compose", "up", "-d", "--no-deps", "--wait", "gateway", LOAD_TEST_ENABLED="false")

    table = ["| Scenario | Cause right | Fix right | Time | Answer |", "| --- | --- | --- | --- | --- |", *rows]
    header = f"# Eval results\n\nModel: {os.environ.get('LLM_MODEL')}. Load: {LOAD_RATE} checkouts a second. Run: {datetime.now():%Y-%m-%d %H:%M}.\n\n"
    (Path(__file__).parent / "results.md").write_text(header + "\n".join(table) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main(sys.argv[1:])
