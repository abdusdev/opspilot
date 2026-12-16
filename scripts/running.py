"""Starts and stops the whole system. Used by opspilot.py."""

import json
import os
import signal
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RUN_DIR = ROOT / ".run"  # logs and process ids of what runs outside Docker
LOAD = "opspilot-load"  # the name of the container that sends checkouts
# name, folder, arguments after "python -m", port it answers on
PROGRAMS = [
    ("telemetry-mcp", "mcp-servers", ["telemetry_mcp"], 8001),
    ("knowledge-mcp", "mcp-servers", ["knowledge_mcp"], 8002),
    ("actions-mcp", "mcp-servers", ["actions_mcp"], 8003),
    ("ai-service", "opspilot-ai", ["uvicorn", "agents.service:app", "--port", "8000"], 8000),
    ("detector", "opspilot-ai", ["ml.detector"], None),
]
# What must answer before the programs above make sense.
CONTAINERS = {"the gateway": 4000, "Prometheus": 9090, "Loki": 3100, "Jaeger": 16686, "the API": 4100, "the dashboard": 3001}


def docker(*args: str, check: bool = True, quiet: bool = False) -> None:
    # The load script is refused unless the gateway has load testing on, so every Compose call here says so.
    environment = {**os.environ, "LOAD_TEST_ENABLED": "true"}
    output = subprocess.DEVNULL if quiet else None
    subprocess.run(["docker", *args], cwd=ROOT, env=environment, check=check, stdout=output, stderr=output)


def answers(port: int) -> bool:
    try:
        urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=2).close()
    except urllib.error.HTTPError:
        return True  # any reply means something is there
    except OSError:
        return False
    return True


def wait_for(name: str, port: int, process: subprocess.Popen | None = None, seconds: int = 180) -> None:
    give_up = time.monotonic() + seconds
    while not answers(port):
        if process and process.poll() is not None:
            sys.exit(f"{name} stopped. See {RUN_DIR / name}.log")
        if time.monotonic() > give_up:
            sys.exit(f"{name} did not answer on port {port}.")
        time.sleep(1)
    print(f"  {name} is up", flush=True)


def is_python(pid: int) -> bool:
    """So that stop never ends some other program that was given an old process id."""
    command = ["tasklist", "/FI", f"PID eq {pid}", "/FO", "CSV", "/NH"] if os.name == "nt" else ["ps", "-p", str(pid), "-o", "command="]
    return "python" in subprocess.run(command, capture_output=True, text=True, check=False).stdout.lower()


def stop_programs() -> None:
    record = RUN_DIR / "pids.json"
    pids = json.loads(record.read_text()) if record.exists() else {}
    for name, pid in pids.items():
        if not is_python(pid):
            continue
        if os.name == "nt":
            subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True, check=False)
        else:
            os.killpg(pid, signal.SIGTERM)
        print(f"  stopped {name}")
    record.unlink(missing_ok=True)


def start_program(name: str, folder: str, args: list[str], python: Path, environment: dict) -> subprocess.Popen:
    """Runs it in the background, so that it keeps running after this script ends."""
    detach = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {"start_new_session": True}
    with (RUN_DIR / f"{name}.log").open("w", encoding="utf-8") as log:
        return subprocess.Popen(
            [str(python), "-m", *args], cwd=ROOT / folder, env=environment, stdin=subprocess.DEVNULL,
            stdout=log, stderr=subprocess.STDOUT, **detach,
        )


def start(python: Path, stand_in: bool) -> None:
    RUN_DIR.mkdir(exist_ok=True)
    stop_programs()
    busy = [port for *_, port in PROGRAMS if port and answers(port)]
    if busy:
        sys.exit(f"Ports already in use: {busy}. Stop what uses them, then try again.")

    docker("compose", "--profile", "opspilot", "up", "--detach", "--build")
    for name, port in CONTAINERS.items():
        wait_for(name, port)
    docker("rm", "--force", LOAD, check=False, quiet=True)
    docker("compose", "run", "--detach", "--name", LOAD, "-e", "LOAD_DURATION=24h", "-e", "LOAD_RATE=20", "k6", quiet=True)
    print("  checkouts are being sent", flush=True)

    environment = {**os.environ, "LOAD_TEST_ENABLED": "true", "PYTHONUNBUFFERED": "1"}
    if stand_in:
        environment["LLM_PROVIDER"] = "fake"
    pids = {}
    for name, folder, args, port in PROGRAMS:
        if name == "detector":
            time.sleep(60)  # the metrics are averages over a minute; before that a healthy shop looks odd
        process = start_program(name, folder, args, python, environment)
        pids[name] = process.pid
        (RUN_DIR / "pids.json").write_text(json.dumps(pids))
        if port:
            wait_for(name, port, process)
        else:
            time.sleep(10)
            if process.poll() is not None:
                sys.exit(f"{name} stopped. See {RUN_DIR / name}.log")
            print(f"  {name} is up", flush=True)


def stop() -> None:
    stop_programs()
    docker("rm", "--force", LOAD, check=False, quiet=True)
    docker("compose", "--profile", "opspilot", "down")
