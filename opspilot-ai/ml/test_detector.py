import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest
from ml import detector

INCIDENT = {
    "signal": {"service": "payments", "anomaly_score": 0.91, "window_start": "2026-12-15T10:00:00Z"},
    "ml_hint": {"label": "redis-latency", "probability": 0.84},
}


class Fake:
    """A tiny web server that answers with a fixed status and remembers every call."""

    def __init__(self, status: int = 200, answer: dict | None = None):
        self.calls: list[tuple[str, str, dict]] = []
        calls, answer = self.calls, answer or {"incident_id": 12}

        class Handler(BaseHTTPRequestHandler):
            def handle_call(self):
                length = int(self.headers.get("content-length", 0))
                calls.append((self.command, self.path, json.loads(self.rfile.read(length) or "{}")))
                self.send_response(status)
                self.send_header("content-type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps(answer).encode())

            do_POST = do_PUT = handle_call

            def log_message(self, *args):
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.server.server_port}"

    def stop(self):
        self.server.shutdown()
        self.server.server_close()


@pytest.fixture
def servers(monkeypatch):
    """A fake API and a fake AI service, wired into the detector."""
    made: list[Fake] = []

    def start(api_status=201, ai_status=202, api_answer=None):
        api, ai = Fake(api_status, api_answer), Fake(ai_status, {"ok": True})
        made.extend([api, ai])
        monkeypatch.setattr(detector, "API_URL", api.url)
        monkeypatch.setattr(detector, "AI_URL", ai.url)
        return api, ai

    yield start
    for fake in made:
        fake.stop()


def test_creates_the_incident_then_tells_the_ai_service(servers):
    api, ai = servers()

    assert detector.report(INCIDENT) is True

    assert api.calls == [("POST", "/internal/incidents", INCIDENT)]
    assert ai.calls == [("POST", "/detections", {"incident_id": 12, **INCIDENT})]


def test_tries_again_when_the_api_is_not_reachable(servers):
    api, ai = servers()
    api.stop()

    assert detector.report(INCIDENT) is False
    assert ai.calls == []


def test_tries_again_when_the_api_refuses_the_incident(servers):
    _, ai = servers(api_status=400, api_answer={"message": ["signal is wrong"]})

    assert detector.report(INCIDENT) is False
    assert ai.calls == []


def test_closes_the_incident_when_the_ai_service_is_not_reachable(servers):
    api, ai = servers()
    ai.stop()

    assert detector.report(INCIDENT) is True  # not tried again, or every reading would make a new incident
    assert api.calls[-1] == ("PUT", "/internal/incidents/12/result", {"status": "failed", "verification": None})
