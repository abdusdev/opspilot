# Run everything

The shop, the monitoring, the detector, the agents, the API, the database and the dashboard, on one computer.

## You need

- Docker Desktop, running, with about 8 GB of free memory.
- Python 3.11 or newer.
- Git Bash on Windows, for the fault scripts.

## 1. Set up (once, and after pulling new code)

```bash
python scripts/opspilot.py setup
```

It creates `.env` (or adds the lines yours is missing, without changing what you set), installs the Python libraries
into `opspilot-ai/.venv`, trains the models and loads the runbooks. The first time it downloads about 1 GB, so it
can take a long while on a slow connection.

## 2. Add your own keys to `.env`

Never commit `.env` or paste a key into chat.

| Setting | Where it comes from |
| --- | --- |
| `GOOGLE_API_KEY` | [Google AI Studio](https://aistudio.google.com/apikey). The agents use it. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | [Google Cloud console](https://console.cloud.google.com/apis/credentials): an OAuth client of type *Web application*. |
| `DASHBOARD_ALLOWED_EMAILS` | The Google address you sign in with. |

On that OAuth client, add both redirect addresses:

- `http://localhost:3001/auth/google/callback` (dashboard)
- `http://localhost:3000/api/auth/google/callback` (shop)

If the consent screen is in testing mode, add your address as a test user.

## 3. Start

```bash
python scripts/opspilot.py start
```

It starts everything, sends 20 checkouts a second and returns. Then open the dashboard at <http://localhost:3001>
and the shop at <http://localhost:3000>. Run it again after changing `.env`.

No key yet? `python scripts/opspilot.py start --stand-in` replaces the language model with fixed rules, so you can see
the whole chain work. It is not AI. You still need the Google sign-in settings to open the dashboard.

## 4. Break something

Wait two minutes after starting, then in Git Bash:

```bash
chaos/redis-latency.sh on
```

In PowerShell write `& "C:\Program Files\Git\bin\bash.exe" chaos/redis-latency.sh on`; plain `bash` may be the
Linux one, which does not work here.

Within about a minute an incident appears on the dashboard with no one typing anything. Open it, read the evidence
and the proposed fix, and approve it. About two and a half minutes later it says whether the fix worked. Then switch
the fault off, which is safe even after a fix:

```bash
chaos/redis-latency.sh off
```

| Script | Root cause | Fix |
| --- | --- | --- |
| `redis-latency.sh` | Redis pauses writes | restart `redis` |
| `db-pool.sh` | `orders` database pool is 2 | set `DB_POOL_MAX` to 20 |
| `bad-deploy.sh` | `payments` version 2 | roll back `payments` |
| `slow-query.sh` | slow query on `orders` | set `SLOW_QUERY_ENABLED` to false |

Leave **five minutes** between faults: the agents look back over five minutes and would still see the last one.

You can also type a question on the dashboard, such as *Why are checkouts slow?*

## 5. Stop

```bash
python scripts/opspilot.py stop
```

The data stays for next time.

## Ports

All on this computer only.

| Port | What | Port | What |
| --- | --- | --- | --- |
| 3000 | shop | 8000 | AI service |
| 3001 | dashboard | 8001 | telemetry-mcp |
| 3002 | Grafana (optional) | 8002 | knowledge-mcp |
| 4000 | shop gateway | 8003 | actions-mcp |
| 4100 | OpsPilot API | 9090 | Prometheus |
| 5433 | OpsPilot database | 3100, 16686 | Loki, Jaeger |

## When something does not work

- **A program did not start:** read its log in `.run/`, for example `.run/ai-service.log`.
- **A port is already in use:** stop whatever uses it, then start again.
- **An incident ends `failed` at once:** usually the API key. See `.run/ai-service.log`.
- **The dashboard will not let you in:** check the three Google settings and your address, then start again.
- **No incident after a fault:** `.run/detector.log` has one line every 5 seconds with what the detector sees.
