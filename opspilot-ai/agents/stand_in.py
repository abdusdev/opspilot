"""A stand-in for the language model, so the whole chain can be run without an API key.

Set LLM_PROVIDER=fake. It is NOT a model: it gathers a fixed list of evidence and applies a few fixed rules
written for the four faults in contracts/scenarios.md. Use it to test the wiring, never to judge the agents.
"""

import ast
import re

from langchain_core.messages import AIMessage, ToolMessage

NOTE = "[stand-in model, not a real AI]"
SERVICES = ("payments", "orders", "gateway", "redis", "web")

# The same checks every time, one tool call per turn. They look back one minute only: the rules cannot tell an
# earlier fault from the present one, as a model reading the times could.
PLAN = [
    ("get_error_rate", {"service": "gateway", "minutes": 1}),
    ("get_error_rate", {"service": "payments", "minutes": 1}),
    ("get_redis_latency", {"minutes": 1}),
    ("get_db_pool", {"service": "orders"}),
    ("get_latency", {"service": "orders", "minutes": 1}),
    ("search_logs", {"service": "payments", "level": "error", "minutes": 1}),
]

# component -> the fix for it
FIXES = {
    "redis": {"action": "restart_container", "target": "redis"},
    "orders DB pool": {"action": "set_config", "target": "orders", "key": "DB_POOL_MAX", "value": "20"},
    "payments": {"action": "rollback_service", "target": "payments"},
    "orders": {"action": "set_config", "target": "orders", "key": "SLOW_QUERY_ENABLED", "value": "false"},
}


def value_of(prompt: str, label: str) -> object:
    """The Python value the agent wrote after "Label: " in its prompt, or None."""
    found = re.search(rf"^{label}: (.+)$", prompt, re.MULTILINE)
    try:
        return ast.literal_eval(found.group(1)) if found else None
    except (SyntaxError, ValueError):
        return found.group(1)


def number(pattern: str, text: str) -> float:
    found = re.search(pattern, text)
    return float(found.group(1)) if found else 0


def diagnose(evidence: list[dict]) -> str | None:
    """The component at fault according to the evidence, or None when nothing looks broken."""
    text = "\n".join(item["summary"] for item in evidence)
    pool = re.search(r"orders is using \d+ of (\d+) database connections", text)
    logs = "\n".join(line for line in text.splitlines() if "log lines in payments" in line)
    # A stray failed command or two is normal after another fault; a Redis fault fails hundreds.
    if number(r"with (\d+) failed commands", text) >= 10 or "redis timeout" in logs.lower():
        return "redis"
    if pool and int(pool.group(1)) < 10:
        return "orders DB pool"
    if number(r"payments failed \d+ of \d+ requests \(([\d.]+)%\)", text) >= 5:
        return "payments"
    if number(r"orders p95 latency is (\d+) ms", text) >= 500:
        return "orders"
    return None


def answer(schema: str, prompt: str) -> dict:
    if schema == "TriageOutput":
        signal = value_of(prompt, "Signal")
        question = str(value_of(prompt, "Question") or "").lower()
        service = signal["service"] if isinstance(signal, dict) else next((s for s in SERVICES if s in question), "gateway")
        hint = value_of(prompt, "ML hint")
        return {"service": service, "severity": "high", "type": hint["label"] if isinstance(hint, dict) else "error"}
    if schema == "RootCauseOutput":
        evidence = value_of(prompt, "Evidence")
        component = diagnose(evidence)
        return {
            "problem_found": component is not None,
            "component": component or "",
            "explanation": f"{NOTE} The evidence points at {component}." if component else f"{NOTE} Nothing looks broken.",
            "evidence_ids": [item["id"] for item in evidence],
            "confidence": "low",
        }
    cause = value_of(prompt, "Root cause")
    fix = FIXES.get(cause["component"], {"action": "none", "target": ""})
    return {**fix, "reason": f"{NOTE} The usual fix for a problem in {cause['component']}.", "risk": "low"}


class Structured:
    def __init__(self, schema: type) -> None:
        self.schema = schema

    def invoke(self, prompt: str) -> object:
        return self.schema(**answer(self.schema.__name__, prompt))


class StandInModel:
    """Has the three calls the agents use."""

    def with_structured_output(self, schema: type) -> Structured:
        return Structured(schema)

    def bind_tools(self, tools: list) -> "StandInModel":
        return self

    async def ainvoke(self, messages: list) -> AIMessage:
        done = sum(isinstance(message, ToolMessage) for message in messages)
        if done >= len(PLAN):
            return AIMessage("The evidence is gathered.")
        name, args = PLAN[done]
        return AIMessage("", tool_calls=[{"name": name, "args": args, "id": f"call-{done + 1}"}])
