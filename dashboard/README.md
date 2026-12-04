# Dashboard

Next.js + TypeScript. Incident list, incident detail with live agent timeline and Approve / Reject, and an Ask box.
Owner: Person C.

## Running it

Needs Node 22.12 or newer.

```bash
npm ci
npm run dev    # http://localhost:3001
```

`npm run lint`, `npm run build` and `npm test` are what CI runs.

## Sample data or the real API

The dashboard runs without the OpsPilot API: by default it shows the made-up incidents in `src/lib/sample/`, which
cover the four faults in [`contracts/scenarios.md`](../contracts/scenarios.md), a run with nothing wrong, and every
incident status.

| Setting | Default | Does |
| --- | --- | --- |
| `DASHBOARD_DATA` | `sample` | `api` shows real incidents instead |
| `OPSPILOT_API_URL` | `http://localhost:4100` | where the API is, when `DASHBOARD_DATA=api` |

Copy `.env.example` to `.env.local` to change them. They are read while the dashboard runs, not when it is built.
The browser only talks to the dashboard, which passes the calls it needs to the API. `/internal` is never passed on.
