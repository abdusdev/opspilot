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

## Sign-in

Every page and every call needs a Google sign-in, and only the email addresses in `DASHBOARD_ALLOWED_EMAILS` get in.
Removing an address shuts that person out at their next request.

1. In the [Google Cloud console](https://console.cloud.google.com/apis/credentials), use ShopLite's OAuth client or
   create one of type **Web application**.
2. Add `http://localhost:3001/auth/google/callback` as an authorised redirect URI.
3. Copy `.env.example` to `.env.local` and fill in the Google client ID and secret, the allowed emails and a long
   random `DASHBOARD_SESSION_SECRET`. For example:
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`
4. Restart the dashboard and open it at the address in `DASHBOARD_URL`.

The session is a signed `HttpOnly` cookie that lasts eight hours.

### How the API knows who is calling

With `DASHBOARD_DATA=api`, every call the dashboard passes on carries `Authorization: Bearer <token>`: a JWT signed
with HS256 and `DASHBOARD_API_SECRET`, with audience `opspilot-api`, the person's email in `sub`, and a life of one
minute. The OpsPilot API checks it and records `sub` as the person who approved or rejected. This is in
[`contracts/api_endpoints.md`](../contracts/api_endpoints.md).

## Live updates

While an incident is open, its page listens to `GET /api/incidents/:id/stream` and also fetches the incident again
every 3 seconds.

The stream's format is in the contract: server-sent events whose `data` is one step as JSON,
`{"step_id": 3, "agent": "investigator", "message": "Checking slow traces"}`, and whose `id` is the `step_id`, so a
reconnecting browser is sent only what it missed. Repeated steps are dropped either way.

## Asking a question

`POST /api/ask` takes `{"question": "…"}` (at most 500 characters) and answers `{"incident_id": 13}`, as in the
contract. The dashboard then opens that incident.

## Running against the real API

1. Start a PostgreSQL database and `opspilot-api` (see [`opspilot-api/README.md`](../opspilot-api/README.md)).
2. In `.env.local` set `DASHBOARD_DATA=api`, `OPSPILOT_API_URL` to the API's address, and the same
   `DASHBOARD_API_SECRET` as the API.
3. Start the dashboard and sign in with Google as above.

Without the Python AI service, a question or an approval ends the incident as `failed`, with a message saying why.
To see every status, add incidents with the API's `/internal` calls (`contracts/api_endpoints.md`).

`src/lib/fixtures/` holds answers recorded from the real API, and `src/lib/real-api.test.ts` checks that the dashboard
understands them. Record them again if the API's answers change.

## Docker

```bash
docker build -t opspilot-dashboard .
docker run --rm -p 127.0.0.1:3001:3001 --env-file .env.local opspilot-dashboard
```

Settings are read when the container starts; nothing secret is built into the image.
