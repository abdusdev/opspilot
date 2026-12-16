import pandas as pd
import pytest
from ml.data import FEATURES, load_splits
from ml.predict import predict
from ml.train import train


@pytest.fixture(scope="module")
def models(tmp_path_factory):
    """Train into a temporary folder, so the tests need no saved model files."""
    folder = tmp_path_factory.mktemp("models")
    train(folder)
    return folder


@pytest.fixture
def rows() -> pd.DataFrame:
    """One real test-set row of each of the five classes."""
    _, _, test = load_splits()
    return test.groupby("answer").head(1)


def test_each_class_is_recognised(models, rows):
    result = predict(rows, models)

    assert len(rows) == 5
    assert list(result["Predicted_Class"]) == list(rows["answer"])
    assert list(result["Is_Anomaly"]) == list(rows["answer"] != "normal")


@pytest.mark.parametrize(
    "break_table, message",
    [
        (lambda table: table.iloc[0:0], "no rows"),
        (lambda table: table.drop(columns=FEATURES[0]), "Missing columns"),
        (lambda table: table[[*table.columns, FEATURES[0]]], "twice"),
        (lambda table: table.assign(redis_avg_seconds="slow"), "not numbers"),
        (lambda table: table.assign(redis_avg_seconds=float("nan")), "empty or infinite"),
        (lambda table: table.assign(redis_avg_seconds=float("inf")), "empty or infinite"),
    ],
)
def test_bad_tables_are_rejected(models, rows, break_table, message):
    with pytest.raises(ValueError, match=message):
        predict(break_table(rows), models)


# The slowest healthy readings seen on a busy computer: unlike anything in training, and still healthy.
BUSY_BUT_HEALTHY = {
    "gateway_avg_seconds": 0.231,
    "gateway_p95_seconds": 0.653,
    "orders_avg_seconds": 0.216,
    "orders_p95_seconds": 0.475,
    "payments_p95_seconds": 0.0237,
    "redis_avg_seconds": 0.0025,
    "gateway_cpu": 0.18,
    "orders_cpu": 0.30,
}


def test_a_healthy_shop_on_a_busy_computer_is_not_an_anomaly(models, rows):
    healthy = rows[rows["answer"] == "normal"].assign(**BUSY_BUT_HEALTHY)

    assert not predict(healthy, models)["Is_Anomaly"].any()
