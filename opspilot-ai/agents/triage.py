from typing import Literal

from pydantic import BaseModel

from agents.llm import get_llm
from agents.state import IncidentState, Triage

TRIAGE_PROMPT = """You are the Triage agent for OpsPilot, an incident-response assistant.
You are given one anomaly signal and a machine-learning hint about what might be wrong.
Decide which service is affected, how severe the incident is (low, medium, high, or
critical), and what kind of problem this is (for example: latency, error, or resource).
Reply with only the service, severity and type - no extra commentary.

Signal: {signal}
ML hint: {ml_hint}
"""


class TriageOutput(BaseModel):
    service: str
    severity: Literal["low", "medium", "high", "critical"]
    type: str


def triage(state: IncidentState) -> IncidentState:
    llm = get_llm().with_structured_output(TriageOutput)
    print("======================================")
    print("Farhan Here is the get_llm()")
    print("====================================")
    prompt = TRIAGE_PROMPT.format(signal=state["signal"], ml_hint=state["ml_hint"])
    result: TriageOutput = llm.invoke(prompt)

    triage_result: Triage = {
        "service": result.service,
        "severity": result.severity,
        "type": result.type,
    }

    return {"triage": triage_result, "status": "investigating"}
