# ShopLite

The fake online shop we break on purpose. Owner: Person C.

- `web/`: Next.js + TypeScript storefront
- `gateway/`, `orders/`, `payments/`: NestJS + TypeScript services
- `k6/`: load script sending about 20 requests per second to `POST /checkout`
- Data: Postgres and Redis

Every service exposes `POST /checkout` (gateway only), `GET /health` and `GET /metrics`,
and writes JSON logs with `timestamp`, `level`, `service`, `message`, `trace_id`.

## What ShopLite is

A small online store. A shopper signs in, browses products, fills a cart, places an order and gets an invoice.
Payment is simulated: no real money or card details are involved.

## Features

- Google sign-in (OAuth 2.0). The first sign-in creates the account.
- Product list with images
- Cart: view, add, change quantity, remove (kept in the browser)
- Checkout with a confirmation message
- Order status and order history
- Invoices to view and download
- Responsive UI

## Request flow

The storefront (`web/`) and the k6 script talk only to the gateway.

```text
web or k6 → gateway → orders → payments → Redis
               │         │
               └─────────┴──→ Postgres
```

The gateway uses Postgres for users, and `orders` uses it for products and orders.

## Routes (proposed)

### Storefront pages (`web/`)

| Page | Shows |
| --- | --- |
| `/` | product list |
| `/cart` | cart |
| `/checkout` | order summary and confirm button |
| `/orders` | order history |
| `/orders/[id]` | order status and items |
| `/orders/[id]/invoice` | invoice, with a PDF download |
| `/signin` | Google sign-in |

### `gateway` (public)

| Method + path | Does |
| --- | --- |
| `GET /auth/google` | start Google sign-in |
| `GET /auth/google/callback` | finish sign-in |
| `GET /auth/me` | the signed-in user |
| `POST /auth/logout` | sign out |
| `GET /products` | product list |
| `POST /checkout` | place and pay for an order (sign-in required) |
| `GET /orders` | the signed-in user's orders |
| `GET /orders/:id` | one of the user's orders |
| `GET /orders/:id/invoice` | download its invoice |

### `orders` (internal)

The gateway passes the signed-in user's ID, and `orders` returns only that user's data.

| Method + path | Does |
| --- | --- |
| `GET /products` | product list from Postgres |
| `POST /orders` | save an order and ask `payments` to charge it |
| `GET /orders` | a user's orders |
| `GET /orders/:id` | one order |
| `GET /orders/:id/invoice` | invoice for an order |

### `payments` (internal)

| Method + path | Does |
| --- | --- |
| `POST /charges` | simulated charge. The same idempotency key is never charged twice. |

`GET /health` and `GET /metrics` exist on all three services.

The card is simulated: a charge above $1,000 is declined and anything else succeeds, so a decline is easy to
reproduce by ordering a lot.

`payments` records each charge in Redis under its idempotency key, in one atomic command, for 24 hours. Sending
the same key again returns the first charge instead of making another. A Redis call gives up after
`REDIS_TIMEOUT_MS` (default 3000), and without Redis nothing is charged. If Redis stored the charge but its
answer arrived too late, the caller sees an error, and the same key later returns that stored charge.

`POST /checkout` takes `{ "items": [{ "productId": 1, "quantity": 2 }] }`. Prices always come from the database.
An order is `pending`, then `paid` or `payment_failed`.

Send an `Idempotency-Key` header and reuse it when retrying: the same key returns the same order and is never
charged twice. Without one, every request is a new order.

| `POST /checkout` answers | When |
| --- | --- |
| `201` | the order is paid |
| `400` | the cart is empty or invalid |
| `401` | nobody is signed in |
| `402` | the payment was declined; the order is saved as `payment_failed` |
| `409` | the same order is still being processed |
| `502` | the payment could not be completed; the order is saved as `payment_failed` |
| `503`, `504` | a service or the database is unavailable or too slow |

## The four faults

The answer key is in [`contracts/scenarios.md`](../contracts/scenarios.md). Every fault is off by default.

| Fault | Switch | What happens | Where it shows |
| --- | --- | --- | --- |
| Redis latency | Toxiproxy delays Redis by 5 s | charges fail after `REDIS_TIMEOUT_MS` (3 s) | `payments` logs `Redis timeout`; `redis_command_duration_seconds` |
| Small database pool | `DB_POOL_MAX=2` on `orders` | under load, requests queue for a connection and some fail | `orders` logs `Database pool exhausted`; `db_pool_waiting` |
| Bad deploy | `PAYMENTS_VERSION=v2` | about 30% of charges fail | `payments` logs `Charge failed in payments v2`; HTTP 500s |
| Slow query | `SLOW_QUERY_ENABLED=true` on `orders` | checkout and order history get slower | `orders` logs `Slow query took`; the span of the query |

`orders` and `payments` read these when they start, so switching one recreates the container. From the repository
root:

```bash
DB_POOL_MAX=2 docker compose up -d --no-deps orders
SLOW_QUERY_ENABLED=true docker compose up -d --no-deps orders
PAYMENTS_VERSION=v2 docker compose up -d --no-deps --build payments

docker compose up -d --no-deps orders payments   # everything back to normal (v1 is still there)
```

- Keep `--no-deps`. Without it, starting `orders` can also recreate `payments` and undo a bad deploy.
- A recreated container takes every switch from your shell or `.env`, so for two faults on `orders`, set both
  in the same command.
- The small pool only hurts under load, such as the k6 script. A new order holds a connection for `DB_WORK_MS`
  (150 ms, standing in for real work), so two connections cannot keep up with 20 checkouts a second.
- The slow query takes `SLOW_QUERY_MS` (600 ms).

## Metrics

Each service answers `GET /metrics` in the Prometheus format, on the ports `4000` (gateway), `4001` (orders) and
`4002` (payments). Prometheus should scrape them from inside the Docker network. Only the gateway is published
on your computer.

| Metric | Services | Shows |
| --- | --- | --- |
| `http_request_duration_seconds{method,route,status}` | all three | latency; its `_count` by `status` gives request and error rates |
| `db_pool_in_use`, `db_pool_max`, `db_pool_waiting` | gateway, orders | database connections in use, allowed, and requests waiting for one |
| `redis_command_duration_seconds{command,outcome}` | payments | Redis latency, including commands that failed |

`status="499"` means the caller gave up before the answer was sent. The usual Node.js process metrics are
included too.

## Traces

The services send traces to the collector in [`observability/`](../observability/README.md). To turn tracing off,
set `OTEL_EXPORTER_OTLP_ENDPOINT` to an empty value and run `docker compose up -d` again.

One checkout is one trace across `gateway`, `orders` and `payments`, with spans for the HTTP calls, the Postgres
queries and the Redis commands. Every log line carries the same `trace_id`, so a log line leads to its trace.
Health checks and metric scrapes are not traced.

## Setting up Google sign-in

Without these steps the shop runs, but nobody can sign in.

1. In the [Google Cloud console](https://console.cloud.google.com/apis/credentials), set up the OAuth consent
   screen, then create an **OAuth client ID** of type **Web application**.
2. Add `http://localhost:3000/api/auth/google/callback` as an authorised redirect URI.
3. Copy `.env.example` to `.env` in the repository root and fill in `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET` and a long random `SESSION_SECRET`. Never commit `.env`.
4. Run `docker compose up -d` again.

The session is a signed token in an `HttpOnly` cookie that lasts seven days. On a server with a domain, use an
`https://` redirect URL so the cookie is sent only over HTTPS.

## Load testing

`k6/checkout.js` sends 20 checkouts a second for 10 minutes. k6 runs in its own container, so there is nothing
to install.

1. In `.env`, set `LOAD_TEST_ENABLED=true` and set `LOAD_TEST_TOKEN` to a long random value, for example the output
   of `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
2. Start the shop: `docker compose up -d --build`.
3. Run the load: `docker compose run --rm k6`.

`LOAD_RATE` and `LOAD_DURATION` change the load: `LOAD_DURATION=2m docker compose run --rm k6`. Set
`LOAD_TEST_ENABLED=false` again afterwards.

k6 cannot sign in with Google, so the gateway has a load-test mode:

- `LOAD_TEST_ENABLED` is `false` by default, and the test token is then rejected.
- When `true`, a request with `Authorization: Bearer <LOAD_TEST_TOKEN>` runs as a dedicated load-test user.
- The gateway does not start in load-test mode with an empty, `replace-me` or short (under 16 characters) token.

## Product images

Images are files in `web/public/products/`. Postgres stores only each image's path (`image_url`).
The sample pictures were drawn for this project.
Storing them as Base64 in the database would make them about a third larger and add database load that has nothing
to do with the faults we are testing.

## Running it

From the repository root:

```bash
docker compose up -d --build  # build and start everything
docker compose ps             # check health
docker compose down           # stop (add -v to also delete the shop database)
```

Open the shop at http://localhost:3000. The gateway is also on http://localhost:4000 for testing.

Inside the Docker network the shop uses `toxiproxy:5433` (Postgres) and `toxiproxy:6380` (Redis), as in
`.env.example`. For debugging from your own computer they are published on `localhost:15433` and
`localhost:16380`, and the Toxiproxy API on `localhost:8474`. Change the first two with `SHOP_DB_HOST_PORT`
and `REDIS_HOST_PORT`.

## Database

One Postgres database, with tables created by the SQL files in `db/migrations/`. The `db-migrate` container
applies any new ones each time the shop starts. Never edit a migration that has been merged; add a new file.

It then loads the sample products from `db/products.json`. Editing that file and starting the shop again updates
them in place; a product is matched by its `slug`.

| Table | Owned by | Holds |
| --- | --- | --- |
| `users` | `gateway` | people who signed in |
| `products` | `orders` | the catalogue |
| `orders` | `orders` | one row per checkout, with its status |
| `order_items` | `orders` | what each order contains, at the price paid |

`orders.user_id` refers to `users.id`. It is the one relationship that crosses services.
