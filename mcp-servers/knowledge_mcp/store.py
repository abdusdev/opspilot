"""What the knowledge tools read.

contracts/api_endpoints.md names the two sources. Runbook sections are in the knowledge_chunks table,
filled by rag/ingest.py and searched by rag/search.py, which is not connected here yet. The incidents
table, written by the API, has no agreed columns and the API is not built. So there is no database code
here yet: the code that reads them has to implement KnowledgeStore.
"""

from dataclasses import dataclass
from typing import Protocol


class StoreError(RuntimeError):
    """The store could not answer. The message is shown to the agent."""


@dataclass(frozen=True)
class RunbookSection:
    runbook: str
    heading: str
    text: str
    similarity: float


@dataclass(frozen=True)
class PastIncident:
    """Field names follow contracts/incident_state.json."""

    incident_id: int
    status: str
    service: str  # triage.service
    component: str  # root_cause.component
    explanation: str  # root_cause.explanation
    action: str  # proposal.action
    target: str  # proposal.target


class KnowledgeStore(Protocol):
    async def runbook_sections(self, query: str, k: int) -> list[RunbookSection]:
        """The k sections closest to the query, the closest first."""

    async def resolved_incidents(self, query: str, k: int) -> list[PastIncident]:
        """The k resolved incidents closest to the query, the closest first."""


class NotConnected:
    """Says what is missing, so that "not connected" is never mistaken for "nothing found"."""

    async def runbook_sections(self, query: str, k: int) -> list[RunbookSection]:
        raise StoreError(
            "Runbook search is not connected yet: this server does not read the knowledge_chunks table."
        )

    async def resolved_incidents(self, query: str, k: int) -> list[PastIncident]:
        raise StoreError(
            "Past incidents are not connected yet: the incidents table has no agreed columns "
            "and the API that writes it is not built."
        )
