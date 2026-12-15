# Shop database is down

## Symptoms

Products, orders and checkout all fail. `gateway` and `orders` both use the shop database (`shop-db`),
so their error rates rise together. `payments` does not use it and stays healthy, although it receives
fewer charges.

## How to check

1. Run `get_error_rate` for `gateway`, `orders` and `payments`. Errors in the first two but not in
   `payments` point to the database.
2. Run `search_logs(orders, "warn", "database", minutes)` for lines such as
   `Idle database connection failed`.
3. Run `get_db_pool(orders)`. A full pool with waiting requests and no connection errors is pool
   exhaustion instead, which has a different fix.

## Fix

Restart the database container: `restart_container(shop-db)`. Restarting does not delete its data. Then
check that the error rates of `gateway` and `orders` return to normal.
