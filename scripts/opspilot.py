"""Set up and run OpsPilot on this computer. From the repository root:

    python scripts/opspilot.py setup      once, and after pulling new code
    python scripts/opspilot.py start      everything; add --stand-in to try it without a Google key
    python scripts/opspilot.py stop

It needs Python 3.11 or newer and Docker.
"""

import argparse
import os
import secrets
import subprocess
import sys
from pathlib import Path

import running

ROOT = Path(__file__).resolve().parent.parent
AI_DIR = ROOT / "opspilot-ai"
VENV = AI_DIR / ".venv"
PYTHON = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
REQUIREMENTS = [AI_DIR / "requirements.txt", AI_DIR / "ml" / "requirements.txt", ROOT / "mcp-servers" / "requirements.txt"]

# Secrets that only this computer needs, so they can be made up here.
LOCAL_SECRETS = ("SESSION_SECRET", "LOAD_TEST_TOKEN", "DASHBOARD_API_SECRET", "DASHBOARD_SESSION_SECRET")
# Values that mean "not filled in yet", including addresses an older .env.example gave that do not work from the host.
NOT_SET = {"", "replace-me", "http://prometheus:9090", "http://loki:3100", "http://jaeger:16686"}
NOT_SET |= {f"postgresql://opspilot:opspilot@localhost:{port}/opspilot" for port in (5432, 5433)}


def run(*command: object, cwd: Path = ROOT) -> None:
    parts = [str(part) for part in command]
    print("> " + " ".join(parts), flush=True)
    subprocess.run(parts, cwd=cwd, check=True)


def settings_in(text: str) -> dict[str, str]:
    lines = (line.partition("=") for line in text.splitlines() if not line.startswith("#"))
    return {name.strip(): value.strip() for name, equals, value in lines if equals}


def fill_env(example: str, current: str) -> str:
    """.env with the missing settings added and the local secrets made up. A value you set is never changed."""
    wanted = settings_in(example)
    for name in LOCAL_SECRETS:
        wanted[name] = secrets.token_hex(32)

    lines = current.splitlines()
    present = set()
    for number, line in enumerate(lines):
        name, equals, value = line.partition("=")
        name = name.strip()
        if not equals or line.startswith("#"):
            continue
        present.add(name)
        if name in wanted and value.strip() in NOT_SET and wanted[name] not in NOT_SET:
            lines[number] = f"{name}={wanted[name]}"

    missing = [f"{name}={value}" for name, value in wanted.items() if name not in present]
    if missing:
        lines += ["", "# Added by scripts/opspilot.py setup", *missing]
    return "\n".join(lines) + "\n"


def write_env(root: Path = ROOT) -> None:
    path = root / ".env"
    current = path.read_text(encoding="utf-8") if path.exists() else ""
    path.write_text(fill_env((root / ".env.example").read_text(encoding="utf-8"), current), encoding="utf-8")
    print(f"{path} is ready. Add your own Google keys to it (see docs/run-everything.md).")


def install() -> None:
    if not PYTHON.exists():
        run(sys.executable, "-m", "venv", VENV)
    wanted = [argument for file in REQUIREMENTS for argument in ("-r", file)]
    run(PYTHON, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", *wanted)


def train() -> None:
    """The model files are not in git, so each computer builds them from the data in opspilot-ai/ml/data/."""
    run(PYTHON, "-m", "ml.train", cwd=AI_DIR)


def load_runbooks() -> None:
    """The Root Cause agent searches the runbooks in the OpsPilot database, which starts empty."""
    run("docker", "compose", "--profile", "opspilot", "up", "--detach", "--wait", "opspilot-db")
    run(PYTHON, "-m", "rag.ingest", cwd=AI_DIR)


def setup() -> None:
    write_env()
    install()
    train()
    load_runbooks()


def start(stand_in: bool) -> None:
    env_file = ROOT / ".env"
    if not PYTHON.exists() or not env_file.exists():
        sys.exit("Run this first: python scripts/opspilot.py setup")
    if not stand_in and settings_in(env_file.read_text(encoding="utf-8")).get("GOOGLE_API_KEY", "") in NOT_SET:
        print("There is no GOOGLE_API_KEY in .env, so investigations will fail. Add it, or use --stand-in.")
    running.start(PYTHON, stand_in)
    print("\nDashboard: http://localhost:3001   Shop: http://localhost:3000")
    print(f"Logs: {running.RUN_DIR}   Stop: python scripts/opspilot.py stop")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=["setup", "start", "stop"])
    parser.add_argument("--stand-in", action="store_true", help="fixed rules instead of the language model")
    arguments = parser.parse_args()
    if arguments.command == "setup":
        setup()
    elif arguments.command == "start":
        start(arguments.stand_in)
    else:
        running.stop()


if __name__ == "__main__":
    main()
