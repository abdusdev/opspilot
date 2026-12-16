"""The AI side of the API: runs the agents for an incident and sends back what they find.

From opspilot-ai/: uvicorn agents.service:app --port 8000
"""

import logging
import os
from datetime import UTC, datetime
from typing import Literal

import httpx
from agents.graph import graph
from fastapi import BackgroundTasks, FastAPI
from pydantic import BaseModel

API_URL = os.environ.get("OPSPILOT_API_URL", "http://127.0.0.1:4100")
app = FastAPI()
logger = logging.getLogger("uvicorn.error")


class Investigation(BaseModel):
    incident_id: int
    question: str


class Detection(BaseModel):
    """What the detector (ml/detector.py) saw. The API already has the incident."""

    incident_id: int
    signal: dict
    ml_hint: dict


class Decision(BaseModel):
    decision: Literal["approved", "rejected"]
    by: str
    at: str
    reason: str | None = None
    idempotency_key: str


def send(method: str, incident_id: int, part: str, body: dict) -> None:
    """One of the API's /internal calls (contracts/api_endpoints.md)."""
    url = f"{API_URL}/internal/incidents/{incident_id}/{part}"
    httpx.request(method, url, json=body, timeout=10).raise_for_status()


def step(incident_id: int, agent: str, message: str) -> None:
    send("POST", incident_id, "steps", {"agent": agent, "message": message})


def result(
    incident_id: int,
    status: str,
    summary: str | None = None,
    verification: dict | None = None,
) -> None:
    send("PUT", incident_id, "result", {"status": status, "verification": verification})
    if summary:
        logger.warning("Incident %s is %s: %s", incident_id, status, summary)


def save(incident_id: int, agent: str, update: dict) -> None:
    """Sends the API what one agent added to the state."""
    if agent == "triage":
        triage = update["triage"]
        step(incident_id, agent, f"{triage['severity']} {triage['type']} problem in {triage['service']}")
        send("PUT", incident_id, "findings", {"triage": triage})
    elif agent == "investigator":
        for item in update["evidence"]:
            send("POST", incident_id, "evidence", item)
            step(incident_id, agent, f"{item['id']} {item['tool']}: {item['summary']}")
    elif agent == "root_cause" and update.get("status") == "no_incident":
        step(incident_id, agent, "Nothing is wrong: latency, errors and logs look normal.")
        result(incident_id, "no_incident")
    elif agent == "root_cause":
        step(incident_id, agent, update["root_cause"]["explanation"])
        send("PUT", incident_id, "findings", {"root_cause": update["root_cause"]})
    elif agent == "remediation":
        proposal = update["proposal"]
        step(incident_id, agent, f"Proposes {proposal['action']} on {proposal['target']}")
        send("PUT", incident_id, "proposal", proposal)


def investigate(state: dict) -> None:
    incident_id = state["incident_id"]
    config = {"configurable": {"thread_id": f"incident-{incident_id}"}}
    try:
        for chunk in graph.stream(state, config, stream_mode="updates"):
            for agent, update in chunk.items():
                if agent != "__interrupt__":  # the pause for approval: the API now waits for a person
                    save(incident_id, agent, update)
    except Exception as error:
        # Without this the incident would stay "investigating" for ever. The name only: details may hold secrets.
        logger.exception("Investigation %s failed", incident_id)
        agent = (graph.get_state(config).next or ("triage",))[0]  # the one that was running
        step(incident_id, agent, f"The investigation stopped: {type(error).__name__}")
        result(incident_id, "failed")


@app.post("/investigations", status_code=202)
def investigations(body: Investigation, background: BackgroundTasks) -> dict:
    state = {"incident_id": body.incident_id, "status": "detected", "question": body.question}
    background.add_task(investigate, state)
    return {"incident_id": body.incident_id}


@app.post("/detections", status_code=202)
def detections(body: Detection, background: BackgroundTasks) -> dict:
    # Between the detector and this service only, so it is not in contracts/. The agents start from the signal.
    state = {"incident_id": body.incident_id, "status": "detected", "signal": body.signal, "ml_hint": body.ml_hint}
    background.add_task(investigate, state)
    return {"incident_id": body.incident_id}


@app.post("/incidents/{incident_id}/decision", status_code=202)
def decision(incident_id: int, body: Decision, background: BackgroundTasks) -> dict:
    # A rejected fix needs nothing more: the API has already saved it, and nothing is run.
    if body.decision == "approved":
        background.add_task(apply_fix, incident_id, body.idempotency_key)
    return {"incident_id": incident_id}


def apply_fix(incident_id: int, idempotency_key: str) -> None:
    from .execute import run_fix
    from .verify import check_fix

    config = {"configurable": {"thread_id": f"incident-{incident_id}"}}
    proposal = graph.get_state(config).values.get("proposal")
    if not proposal:
        result(
            incident_id,
            "failed",
            verification={"checked_at": "", "summary": "No proposal found for incident"},
        )
        return
    applied = run_fix(
        incident_id,
        proposal,
        idempotency_key,
        step_fn=step,
        result_fn=lambda iid, st, ver: result(iid, st, verification=ver),
    )
    if applied:
        try:
            check_fix(
                incident_id,
                result_fn=lambda iid, st, ver: result(iid, st, verification=ver),
            )
        except Exception as error:  # noqa: BLE001
            reason = str(error) or type(error).__name__
            result(
                incident_id,
                "failed",
                verification={
                    "checked_at": datetime.now(UTC).isoformat(),
                    "summary": f"Verification failed: {reason}",
                },
            )
