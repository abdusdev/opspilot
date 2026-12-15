"""Load the dataset and split it by run, never by row."""

from pathlib import Path

import pandas as pd

ML_DIR = Path(__file__).parent
DATASET = ML_DIR / "opspilot-dataset-final.csv"

# The models expect exactly these columns, in this order.
# run_id and time are left out on purpose: run_id contains the fault name.
FEATURES = [
    "gateway_requests_per_sec",
    "gateway_error_rate",
    "gateway_avg_seconds",
    "gateway_p95_seconds",
    "orders_requests_per_sec",
    "orders_error_rate",
    "orders_avg_seconds",
    "orders_p95_seconds",
    "payments_requests_per_sec",
    "payments_error_rate",
    "payments_avg_seconds",
    "payments_p95_seconds",
    "orders_db_pool_in_use",
    "orders_db_pool_waiting",
    "redis_avg_seconds",
    "gateway_cpu",
    "orders_cpu",
    "payments_cpu",
]


def load_splits() -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Return the train (runs up to 110), validation (111, 112) and test (113 up) rows."""
    rows = pd.read_csv(DATASET)
    rows = rows[rows["run_id"] != "test-001"]  # an early trial run, not part of the batch
    rows = rows.sort_values(["run_id", "time"]).reset_index(drop=True)

    # "db-pool-107" is run number 107
    run_number = rows["run_id"].str.split("-").str[-1].astype(int)
    train = rows[run_number <= 110]
    validation = rows[run_number.between(111, 112)]
    test = rows[run_number >= 113]
    return train, validation, test
