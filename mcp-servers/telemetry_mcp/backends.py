"""The only code that talks to Prometheus, Loki and Jaeger. Every call is a GET."""

import math

import httpx


class BackendError(RuntimeError):
    """A monitoring tool could not answer. The message is shown to the agent."""


class Backends:
    def __init__(self, http: httpx.AsyncClient, prometheus_url: str, loki_url: str, jaeger_url: str):
        self._http = http
        self._prometheus = prometheus_url.rstrip("/")
        self._loki = loki_url.rstrip("/")
        self._jaeger = jaeger_url.rstrip("/")

    async def _get(self, tool: str, url: str, params: dict) -> dict:
        try:
            response = await self._http.get(url, params=params)
            response.raise_for_status()
            return response.json()
        except (httpx.HTTPError, ValueError) as error:
            raise BackendError(f"{tool} did not answer: {error}") from error

    async def metric(self, query: str, at: float) -> list[tuple[dict, float]]:
        """Value of a PromQL expression at one moment, as (labels, value). NaN is left out."""
        body = await self._get("Prometheus", f"{self._prometheus}/api/v1/query", {"query": query, "time": at})
        series = [(item["metric"], float(item["value"][1])) for item in body["data"]["result"]]
        return [(labels, value) for labels, value in series if math.isfinite(value)]

    async def metric_range(self, query: str, start: float, end: float, step: int) -> list[tuple[float, float]]:
        """(time, value) points of an expression that gives one series. NaN is left out."""
        params = {"query": query, "start": start, "end": end, "step": step}
        body = await self._get("Prometheus", f"{self._prometheus}/api/v1/query_range", params)
        result = body["data"]["result"]
        if not result:
            return []
        points = [(float(at), float(value)) for at, value in result[0]["values"]]
        return [(at, value) for at, value in points if math.isfinite(value)]

    async def log_count(self, query: str, minutes: int, at: float) -> int:
        params = {"query": f"sum(count_over_time({query} [{minutes}m]))", "time": int(at * 1e9)}
        body = await self._get("Loki", f"{self._loki}/loki/api/v1/query", params)
        result = body["data"]["result"]
        return int(float(result[0]["value"][1])) if result else 0

    async def log_lines(self, query: str, start: float, end: float, limit: int) -> list[str]:
        """Matching lines, newest first."""
        params = {
            "query": query,
            "start": int(start * 1e9),
            "end": int(end * 1e9),
            "limit": limit,
            "direction": "backward",
        }
        body = await self._get("Loki", f"{self._loki}/loki/api/v1/query_range", params)
        entries = [entry for stream in body["data"]["result"] for entry in stream["values"]]
        entries.sort(key=lambda entry: int(entry[0]), reverse=True)
        return [entry[1] for entry in entries[:limit]]

    async def traces(self, service: str, start: float, end: float, limit: int) -> list[dict]:
        """The most recent traces that pass through a service."""
        params = {"service": service, "start": int(start * 1e6), "end": int(end * 1e6), "limit": limit}
        body = await self._get("Jaeger", f"{self._jaeger}/api/traces", params)
        return body.get("data") or []
