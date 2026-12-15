from agents.apply import apply_node
from agents.investigator import investigator_node
from agents.remediation import remediation_node
from agents.root_cause import root_cause_node
from agents.state import IncidentState
from agents.triage import triage
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt


def approval_node(state: IncidentState) -> IncidentState:
    decision = interrupt({"proposal": state["proposal"]})

    if decision["approved"]:
        return {
            "status": "executing",
            "approval": {"status": "approved", "by": "human", "at": None, "reason": None},
        }

    return {
        "status": "rejected",
        "approval": {
            "status": "rejected",
            "by": "human",
            "at": None,
            "reason": decision["reason"],
        },
    }


def after_root_cause(state: IncidentState) -> str:
    # Nothing wrong means nothing to fix, so nobody is asked to approve anything.
    return END if state["status"] == "no_incident" else "remediation"


def after_remediation(state: IncidentState) -> str:
    return END if state["status"] == "failed" else "approval"


def after_approval(state: IncidentState) -> str:
    # A rejected fix is never run.
    return "apply" if state["status"] == "executing" else END


graph_builder = StateGraph(IncidentState)
graph_builder.add_node("triage", triage)
graph_builder.add_node("investigator", investigator_node)
graph_builder.add_node("root_cause", root_cause_node)
graph_builder.add_node("remediation", remediation_node)
graph_builder.add_node("approval", approval_node)
graph_builder.add_node("apply", apply_node)

graph_builder.add_edge(START, "triage")
graph_builder.add_edge("triage", "investigator")
graph_builder.add_edge("investigator", "root_cause")
graph_builder.add_conditional_edges("root_cause", after_root_cause, ["remediation", END])
graph_builder.add_conditional_edges("remediation", after_remediation, ["approval", END])
graph_builder.add_conditional_edges("approval", after_approval, ["apply", END])
graph_builder.add_edge("apply", END)

graph = graph_builder.compile(checkpointer=MemorySaver())

example_state: IncidentState = {
    "incident_id": 12,
    "status": "detected",
    "signal": {
        "service": "payments",
        "anomaly_score": 0.91,
        "window_start": "2026-11-25T20:14:00Z",
    },
    "ml_hint": {"label": "redis_timeout", "probability": 0.84},
}

if __name__ == "__main__":
    config = {"configurable": {"thread_id": f"incident-{example_state['incident_id']}"}}
    result = graph.invoke(example_state, config)

    while "__interrupt__" in result:
        proposal = result["__interrupt__"][0].value["proposal"]
        print("\nProposed fix:")
        print(proposal)

        answer = input("Approve? (y/n): ").strip().lower()
        if answer == "y":
            print(f"Running {proposal['action']} on {proposal['target']} ...")
            result = graph.invoke(Command(resume={"approved": True}), config)
        else:
            reason = input("Why reject this? ")
            result = graph.invoke(
                Command(resume={"approved": False, "reason": reason}), config
            )

    print("\nFinal state:")
    print(result)
