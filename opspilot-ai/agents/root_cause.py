from typing import Literal

from pydantic import BaseModel

from agents.llm import get_llm
from agents.state import IncidentState, RootCause
from rag.search import search_runbooks

ROOT_CAUSE_PROMPT = """You are the Root Cause agent for OpsPilot, an incident-response assistant.
A Triage agent identified the affected service and an Investigator agent already gathered evidence.
Use the evidence and the runbook excerpt below to explain what is actually broken. Name the component
at fault, explain why in plain language, list which evidence ids support your explanation, and say how
confident you are.

Triage: {triage}
Evidence: {evidence}

Matching runbook section(s):
{runbook_text}
"""


class RootCauseOutput(BaseModel):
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

    root_cause: RootCause = {
        "component": result.component,
        "explanation": result.explanation,
        "evidence_ids": result.evidence_ids,
        "confidence": result.confidence,
    }

    return {"root_cause": root_cause}
