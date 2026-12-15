from typing import Literal

from agents.llm import get_llm
from agents.state import IncidentState, Triage
from pydantic import BaseModel

TRIAGE_PROMPT = """You are the Triage agent for OpsPilot, an incident-response assistant.
You are given either an anomaly signal with a machine-learning hint about what might be wrong, or a
question that a person asked about the shop.
Decide which service is affected, how severe the incident is (low, medium, high, or
critical), and what kind of problem this is (for example: latency, error, or resource).
The service must be one of: gateway, orders, payments. These are the services with metrics; a problem
with Redis shows up in payments. For a question about the whole shop, or about an action such as
checkout, choose gateway: every request goes through it.
Reply with only the service, severity and type - no extra commentary.

Signal: {signal}
ML hint: {ml_hint}
Question: {question}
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
    prompt = TRIAGE_PROMPT.format(
        signal=state.get("signal"), ml_hint=state.get("ml_hint"), question=state.get("question")
    )
    result: TriageOutput = llm.invoke(prompt)

    triage_result: Triage = {
        "service": result.service,
        "severity": result.severity,
        "type": result.type,
    }

    return {"triage": triage_result, "status": "investigating"}
