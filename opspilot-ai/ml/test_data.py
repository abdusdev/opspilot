from ml.data import FEATURES, load_splits


def test_split_sizes():
    splits = load_splits()

    assert [len(rows) for rows in splits] == [1779, 353, 354]
    assert [rows["run_id"].nunique() for rows in splits] == [40, 8, 8]


def test_no_run_is_in_two_sets():
    train, validation, test = (set(rows["run_id"]) for rows in load_splits())

    assert not train & validation
    assert not train & test
    assert not validation & test


def test_features_do_not_give_the_answer_away():
    assert len(FEATURES) == 18
    assert not {"run_id", "time", "answer"} & set(FEATURES)
