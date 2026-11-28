from typing import Literal, Optional, TypedDict

IncidentStatus = Literal[
    "detected",
    "investigating",
    "awaiting_approval",
    "executing",
    "resolved",
    "fix_ineffective",
    "rejected",
    "no_incident",
    "failed",
]


class Signal(TypedDict):
    service: str
    anomaly_score: float
    window_start: str


class MLHint(TypedDict):
    label: str
    probability: float


Severity = Literal["low", "medium", "high", "critical"]


class Triage(TypedDict):
    service: str
    severity: Severity
    type: str


class Evidence(TypedDict):
    id: str
    tool: str
    summary: str


class RootCause(TypedDict):
    component: str
    explanation: str
    evidence_ids: list[str]
    confidence: str


class Proposal(TypedDict):
    action: str
    target: str
    reason: str
    risk: str
    idempotency_key: str


class Approval(TypedDict):
    status: str
    by: Optional[str]
    at: Optional[str]
    reason: Optional[str]


class IncidentState(TypedDict, total=False):
    incident_id: int
    status: IncidentStatus
    signal: Signal
    ml_hint: MLHint
    triage: Triage
    evidence: list[Evidence]
    root_cause: RootCause
    proposal: Proposal
    approval: Approval
    verification: Optional[dict]
