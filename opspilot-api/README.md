# OpsPilot API

NestJS API between the dashboard and the Python AI. Endpoints and shapes are in
`../contracts/api_endpoints.md`. Owner: Person C.

| File in `src/` | What it does |
| --- | --- |
| `app.module.ts` | puts the parts together; `main.ts` starts it |
| `controllers.ts` | the addresses: `/health`, `/api` for the dashboard, `/internal` for the AI |
| `incident-id.ts` | checks the `:id` in a path |
| `incidents.service.ts` | what each call does, with the SQL |
| `status.ts` | which status an incident may move to |
| `db.ts` | the connection and the four tables, created at start |
| `auth.ts` | checks the dashboard's sign-in token |
| `dto.ts` | the request bodies |
| `ai.ts` | the two calls to the AI |

## Run

Needs a PostgreSQL database. From this folder:

```bash
npm install
npm run build
OPSPILOT_DB_URL=postgresql://opspilot:opspilot@localhost:5432/opspilot \
DASHBOARD_API_SECRET=<the same 32+ character secret as the dashboard> npm start
```

| Setting | Default | What it is |
| --- | --- | --- |
| `OPSPILOT_DB_URL` | none, required | the OpsPilot database |
| `DASHBOARD_API_SECRET` | none | without it every `/api` call is refused |
| `AI_URL` | `http://127.0.0.1:8000` | the Python AI (`agents/service.py`) |
| `PORT`, `HOST` | `4100`, `127.0.0.1` | where it listens. `/internal` has no sign-in, so keep it private |

For the dashboard to use it, set `DASHBOARD_DATA=api` in `dashboard/.env.local`.

`GET /health` answers `{"status": "ok"}` when the database can be reached, and `503` when not.

`npm test` needs no database: it checks the routes and their errors, the sign-in token, the status rules, what happens
when the AI cannot be reached, and the stream of steps. A real database was used to walk one whole incident through
every call; that walk is described in the pull request.

## How it behaves

- A new incident has `approval: null` until a fix is proposed; the proposal sets it to `pending`.
- A step, evidence or finding is accepted while the incident is open (`detected`, `investigating`, `awaiting_approval`,
  `executing`); a finished incident answers `409`.
- The stream hands out new steps from memory, so it works with **one API process**. It stays open after the incident
  finishes: the dashboard closes it itself, and a server that closed it would make the browser reconnect for ever.
- `/internal` has no sign-in. It is safe only because the API listens on `127.0.0.1` (in Docker, because the port is
  published on `127.0.0.1` only). Do not publish it on another address.
- If the AI cannot be reached when a question or a decision is sent, the incident becomes `failed` and says why.

## Not built yet

- `actions-mcp` does not read the approvals in `actions_audit` yet, so no approved fix can run.
- `knowledge-mcp` does not read past incidents yet.
