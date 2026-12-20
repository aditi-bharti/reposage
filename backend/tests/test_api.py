from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_analyze_rejects_bad_url():
    r = client.post("/repos", json={"url": "not-a-url"})
    assert r.status_code == 400


def test_missing_repo_returns_404():
    assert client.get("/repos/999999").status_code == 404
    assert client.get("/overview/999999").status_code == 404
    assert client.delete("/repos/999999").status_code == 404