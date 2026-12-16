from pathlib import Path

import opspilot
import pytest
from opspilot import LOCAL_SECRETS, REQUIREMENTS, fill_env, settings_in

EXAMPLE = (Path(__file__).resolve().parents[1] / ".env.example").read_text(encoding="utf-8")


def test_a_new_env_gets_every_setting_and_made_up_local_secrets() -> None:
    values = settings_in(fill_env(EXAMPLE, ""))

    assert set(values) == set(settings_in(EXAMPLE))
    for name in LOCAL_SECRETS:
        assert len(values[name]) == 64
    assert values["GOOGLE_API_KEY"] == "replace-me"  # only the person can get this one


def test_what_you_set_is_never_changed() -> None:
    mine = "# mine\nGOOGLE_API_KEY=abc\nSESSION_SECRET=keep\nDB_POOL_MAX=2\n"

    text = fill_env(EXAMPLE, mine)

    assert text.startswith(mine)
    assert fill_env(EXAMPLE, text) == text  # running it again changes nothing


def test_placeholders_and_docker_only_addresses_are_replaced() -> None:
    values = settings_in(fill_env(EXAMPLE, "PROMETHEUS_URL=http://prometheus:9090\nLOAD_TEST_TOKEN=\n"))

    assert values["PROMETHEUS_URL"] == "http://127.0.0.1:9090"
    assert len(values["LOAD_TEST_TOKEN"]) == 64


def test_setup_does_its_steps_in_order(monkeypatch: pytest.MonkeyPatch) -> None:
    done = []
    monkeypatch.setattr(opspilot, "write_env", lambda: done.append("env"))
    monkeypatch.setattr(opspilot, "run", lambda *command, cwd=None: done.append(" ".join(map(str, command[1:]))))

    opspilot.setup()

    assert done[0] == "env"
    order = ["pip install", "-m ml.train", "up --detach --wait opspilot-db", "-m rag.ingest"]
    positions = [next(i for i, command in enumerate(done) if step in command) for step in order]
    assert positions == sorted(positions)


def test_the_requirement_files_exist() -> None:
    assert all(file.is_file() for file in REQUIREMENTS)
