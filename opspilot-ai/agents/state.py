from typing import Literal, NotRequired, TypedDict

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
    # set_config only: which setting, and the value to give it
    key: NotRequired[str]
    value: NotRequired[str]


class Approval(TypedDict):
    status: str
    by: str | None
    at: str | None
    reason: str | None


class IncidentState(TypedDict, total=False):
    incident_id: int
    status: IncidentStatus
    question: str  # set instead of signal and ml_hint when a person asked
    signal: Signal
    ml_hint: MLHint
    triage: Triage
    evidence: list[Evidence]
    root_cause: RootCause
    proposal: Proposal
    approval: Approval
    verification: dict | None
