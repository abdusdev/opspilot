"""Train both models and save them. From opspilot-ai/: python -m ml.train"""

from pathlib import Path

import joblib
import numpy as np
from ml.data import FEATURES, ML_DIR, load_splits
from sklearn.ensemble import IsolationForest, RandomForestClassifier

# A row with more than 5% failed requests counts as an anomaly, whatever the detector says.
ERROR_COLS = ["gateway_error_rate", "orders_error_rate", "payments_error_rate"]
ERROR_LIMIT = 0.05

# A row the detector finds unusual only counts when a symptom is there too. On a busy computer a healthy shop has
# timings the training runs never showed (p95 up to 0.65 s seen), but no slow requests like these and no queue.
SYMPTOM_LIMITS = {"gateway_p95_seconds": 0.75, "orders_p95_seconds": 0.75, "orders_db_pool_waiting": 0}


def train(folder: Path = ML_DIR) -> None:
    """Fit both models on the training runs and save them into `folder`."""
    rows, _, _ = load_splits()
    normal = rows.loc[rows["answer"] == "normal", FEATURES]

    # Anomaly detector: learns only what a healthy shop looks like.
    iso = IsolationForest(n_estimators=200, contamination="auto", random_state=42)
    iso.fit(normal)
    # A higher score means a stranger row. 95% of healthy rows score below this cutoff.
    threshold = np.quantile(-iso.score_samples(normal), 0.95)

    # Classifier: learns which of the five answers a row is.
    forest = RandomForestClassifier(n_estimators=200, class_weight="balanced", random_state=42)
    forest.fit(rows[FEATURES], rows["answer"])

    config = {
        "features": FEATURES,
        "iso_threshold": float(threshold),
        "error_cols": ERROR_COLS,
        "error_rule_limit": ERROR_LIMIT,
        "symptom_limits": SYMPTOM_LIMITS,
        "model_version": "1.1",
        "random_state": 42,
    }
    joblib.dump(iso, folder / "isolation_forest.pkl")
    joblib.dump(forest, folder / "random_forest.pkl")
    joblib.dump(config, folder / "config.pkl")
    print(f"Saved isolation_forest.pkl, random_forest.pkl and config.pkl to {folder}")


if __name__ == "__main__":
    train()
