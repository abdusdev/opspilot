"""Is something wrong with the shop, and which fault is it?"""

from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from ml.data import ML_DIR
from sklearn.ensemble import IsolationForest, RandomForestClassifier


def load_models(folder: Path = ML_DIR) -> tuple[IsolationForest, RandomForestClassifier, dict]:
    """Load the three files that `train` saved. Only load files you trained yourself."""
    iso = joblib.load(folder / "isolation_forest.pkl")
    forest = joblib.load(folder / "random_forest.pkl")
    config = joblib.load(folder / "config.pkl")
    return iso, forest, config


def detect(table: pd.DataFrame, iso: IsolationForest, config: dict) -> pd.Series:
    """True for each row that looks unhealthy."""
    values = table[config["features"]]
    strange = -iso.score_samples(values) > config["iso_threshold"]
    limits = config["symptom_limits"]
    symptom = (values[list(limits)] > pd.Series(limits)).any(axis=1)
    failing = values[config["error_cols"]].max(axis=1) > config["error_rule_limit"]
    return failing | (strange & symptom)


def check_table(table: pd.DataFrame, features: list[str]) -> pd.DataFrame:
    """Return the feature columns in training order, or say what is wrong with them."""
    if table.empty:
        raise ValueError("The table has no rows.")
    if not table.columns.is_unique:
        raise ValueError("The table has a column twice.")
    missing = [name for name in features if name not in table.columns]
    if missing:
        raise ValueError(f"Missing columns: {missing}")
    values = table[features]
    not_numbers = values.select_dtypes(exclude="number").columns.tolist()
    if not_numbers:
        raise ValueError(f"These columns are not numbers: {not_numbers}")
    if not np.isfinite(values.to_numpy(dtype=float, na_value=np.nan)).all():
        raise ValueError("The table has an empty or infinite value.")
    return values


def predict(table: pd.DataFrame, folder: Path = ML_DIR) -> pd.DataFrame:
    """Return Is_Anomaly and Predicted_Class for every row of `table`."""
    iso, forest, config = load_models(folder)
    values = check_table(table, config["features"])
    return pd.DataFrame(
        {
            "Is_Anomaly": detect(values, iso, config),
            "Predicted_Class": forest.predict(values),
        },
        index=table.index,
    )
