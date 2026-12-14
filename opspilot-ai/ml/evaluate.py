"""Print how good the saved models are. From opspilot-ai/: python -m ml.evaluate"""

from pathlib import Path

import numpy as np
import pandas as pd
from ml.data import ML_DIR, load_splits
from ml.predict import detect, load_models
from sklearn.metrics import accuracy_score, classification_report, f1_score


def report(title: str, actual: pd.Series, predicted: np.ndarray) -> None:
    """Print the accuracy, the classification report and the confusion matrix."""
    print(f"\n=== {title} ===")
    print(f"Accuracy: {accuracy_score(actual, predicted):.4f}")
    print(classification_report(actual, predicted, digits=4))
    print(pd.crosstab(actual.to_numpy(), predicted, rownames=["actual"], colnames=["predicted"]))


def evaluate(folder: Path = ML_DIR) -> None:
    """Score both models on the train, validation and test rows."""
    iso, forest, config = load_models(folder)

    for name, rows in zip(["train", "validation", "test"], load_splits()):
        # The detector only says normal or anomaly, so every fault counts as "anomaly".
        actual = rows["answer"].where(rows["answer"] == "normal", "anomaly")
        predicted = np.where(detect(rows, iso, config), "anomaly", "normal")
        report(f"Anomaly detector, {name}", actual, predicted)

        predicted = forest.predict(rows[config["features"]])
        report(f"Classifier, {name}", rows["answer"], predicted)
        print(f"Macro F1: {f1_score(rows['answer'], predicted, average='macro'):.4f}")


if __name__ == "__main__":
    evaluate()
