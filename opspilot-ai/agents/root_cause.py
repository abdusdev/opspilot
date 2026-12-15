from typing import Literal

from agents.llm import get_llm
from agents.state import IncidentState, RootCause
from pydantic import BaseModel
from rag.search import search_runbooks

ROOT_CAUSE_PROMPT = """You are the Root Cause agent for OpsPilot, an incident-response assistant.
A Triage agent guessed the affected service from an anomaly alert, before any evidence was gathered.
Alerts can be false alarms. An Investigator agent then gathered evidence.

First decide from the evidence whether something is really broken now. If latency, error rates and
logs look normal, set problem_found to false. Do not trust the alert or the triage over the evidence.

If something is broken, set problem_found to true and use the runbook excerpt below. Name the component
at fault, explain why in plain language, list which evidence ids support your explanation, and say how
confident you are.

Triage: {triage}
Evidence: {evidence}

Matching runbook section(s):
{runbook_text}
"""


class RootCauseOutput(BaseModel):
    problem_found: bool
    component: str
    explanation: str
    evidence_ids: list[str]
    confidence: Literal["low", "medium", "high"]


def root_cause_node(state: IncidentState) -> IncidentState:
    evidence = state["evidence"]
    query = " ".join(item["summary"] for item in evidence)
    matches = search_runbooks(query, k=2)
    runbook_text = "\n\n".join(f"{m['title']}:\n{m['text']}" for m in matches)

    llm = get_llm().with_structured_output(RootCauseOutput)
    prompt = ROOT_CAUSE_PROMPT.format(
        triage=state["triage"], evidence=evidence, runbook_text=runbook_text
    )
    result: RootCauseOutput = llm.invoke(prompt)

    if not result.problem_found:
        # A false alarm: there is no root cause, and the graph stops here.
        return {"status": "no_incident"}

    root_cause: RootCause = {
        "component": result.component,
        "explanation": result.explanation,
        "evidence_ids": result.evidence_ids,
        "confidence": result.confidence,
    }

    return {"root_cause": root_cause}
