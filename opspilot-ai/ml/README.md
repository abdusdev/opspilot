# ML models

Two models, trained on the metrics collected during the chaos runs:

- **Anomaly detector** (Isolation Forest, plus an error-rate rule): is something wrong?
- **Classifier** (Random Forest): is it `normal`, `redis-latency`, `db-pool`, `bad-deploy` or `slow-query`?

| File | What it does |
| --- | --- |
| `opspilot-dataset-final.csv` | the data: one row is 30 seconds of the shop's metrics |
| `data.py` | loads the data and splits it **by run, never by row** |
| `train.py` | trains both models and saves them as `.pkl` files |
| `evaluate.py` | prints accuracy, the classification report and the confusion matrix |
| `predict.py` | answers for new rows |

## Run it

From the `opspilot-ai/` folder:

```bash
pip install -r ml/requirements.txt
python -m ml.train       # writes the .pkl files (they are not committed)
python -m ml.evaluate    # prints how good they are
```

Use the trained models from Python:

```python
from ml.predict import predict

result = predict(table)  # table: a pandas DataFrame with the columns in data.FEATURES
```

## Limits

- The models know only these four faults, at the load used in the chaos runs (20 requests per second).
- Nothing sends them live metrics yet.
