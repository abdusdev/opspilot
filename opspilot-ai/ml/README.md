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
| `detector.py` | watches the live shop; when something is wrong it creates the incident in the API and starts the agents |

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

## Watch the live shop

With the shop running and the models trained:

```bash
python -m ml.detector    # one line every 5 seconds, Ctrl+C to stop
```

It reads the same numbers as `chaos/export.py` from Prometheus (`PROMETHEUS_URL`). When the classifier has
named the same fault for 30 seconds in a row, it prints `INCIDENT` and the body for `POST /internal/incidents`.

## Limits

- The models know only these four faults, at the load used in the chaos runs (20 requests per second).
- A row is unhealthy when more than 5% of requests fail, or when the Isolation Forest finds it unusual **and** there
  is a symptom: a p95 above 0.75 s or requests waiting for a database connection. A healthy shop on a busy computer
  is unusual to the forest but shows no symptom. A fault that stays under all of these is not detected.
