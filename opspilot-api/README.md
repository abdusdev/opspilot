# OpsPilot API

NestJS API between the dashboard and the Python AI. Endpoints and shapes are in
`../contracts/api_endpoints.md`. Owner: Person C.

| File in `src/` | What it does |
| --- | --- |
| `controllers.ts` | the addresses: `/api` for the dashboard, `/internal` for the AI |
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
| `AI_URL` | `http://localhost:8000` | the Python AI |
| `PORT`, `HOST` | `4100`, `127.0.0.1` | where it listens. `/internal` has no sign-in, so keep it private |

For the dashboard to use it, set `DASHBOARD_DATA=api` in `dashboard/.env.local`.

`npm test` checks the sign-in token and the status rules; it needs no database.

## Not built yet

- The AI service behind `AI_URL`. Until it exists, a question or an approval ends the incident as `failed`.
- `actions-mcp` and `knowledge-mcp` do not read these tables yet.
