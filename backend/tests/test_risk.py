import pytest

from app.routers.risk import _add_changes
from app.services.pr_analyzer import make_gate

OLD = {"commit": "a", "files": [{"path": "x.py", "score": 10.0, "change": 2.0}]}


def test_change_after_new_commit():
    new = {"commit": "b", "files": [{"path": "x.py", "score": 15.5}, {"path": "y.py", "score": 3.0}]}
    _add_changes(new, OLD)
    assert [f["change"] for f in new["files"]] == [5.5, None]


def test_same_commit_keeps_earlier_change():
    new = {"commit": "a", "files": [{"path": "x.py", "score": 10.0}]}
    _add_changes(new, OLD)
    assert new["files"][0]["change"] == 2.0


def test_first_run_has_no_change():
    new = {"commit": "a", "files": [{"path": "x.py", "score": 10.0}]}
    _add_changes(new, None)
    assert "change" not in new["files"][0]


@pytest.mark.parametrize(
    "score, verdict", [(40.0, "fail"), (20.0, "warn"), (19.9, "pass"), (None, "pass")]
)
def test_pr_gate(score, verdict):
    files = [{"path": "x.py", "score": score, "reasons": []}]
    assert make_gate(files)["verdict"] == verdict
