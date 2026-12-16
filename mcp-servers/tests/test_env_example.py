"""The programs on the host read .env, so the addresses in .env.example must work from the host."""

from pathlib import Path
from urllib.parse import urlsplit

EXAMPLE = Path(__file__).resolve().parents[2] / ".env.example"


def test_addresses_for_host_programs_are_local() -> None:
    lines = EXAMPLE.read_text(encoding="utf-8").splitlines()
    values = dict(line.split("=", 1) for line in lines if "=" in line and not line.startswith("#"))
    for name in ("PROMETHEUS_URL", "LOKI_URL", "JAEGER_URL", "OPSPILOT_DB_URL"):
        assert urlsplit(values[name]).hostname in ("127.0.0.1", "localhost"), name
