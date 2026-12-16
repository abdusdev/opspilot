import json

import pytest
import running


def test_stop_only_ends_python_processes_it_recorded(tmp_path, monkeypatch: pytest.MonkeyPatch) -> None:
    (tmp_path / "pids.json").write_text(json.dumps({"ai-service": 111, "old": 222}))
    ended = []
    monkeypatch.setattr(running, "RUN_DIR", tmp_path)
    monkeypatch.setattr(running, "is_python", lambda pid: pid == 111)  # 222 now belongs to something else
    monkeypatch.setattr(running.subprocess, "run", lambda command, **_: ended.append(command))
    monkeypatch.setattr(running.os, "killpg", lambda pid, _signal: ended.append(pid), raising=False)

    running.stop_programs()

    assert len(ended) == 1 and "111" in str(ended[0])
    assert not (tmp_path / "pids.json").exists()


def test_start_refuses_when_a_port_is_taken(tmp_path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(running, "RUN_DIR", tmp_path)
    monkeypatch.setattr(running, "answers", lambda port: port == 8000)
    monkeypatch.setattr(running, "docker", lambda *a, **k: pytest.fail("must stop before Docker"))

    with pytest.raises(SystemExit, match="8000"):
        running.start(tmp_path / "python", stand_in=False)
