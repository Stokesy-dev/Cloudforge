from fastapi.testclient import TestClient
from app.public_demo import app


def test_public_walkthrough_has_no_build_or_auth_routes():
    client = TestClient(app)
    walkthrough = client.get("/api/walkthrough")
    assert walkthrough.status_code == 200
    assert walkthrough.json()["mode"] == "simulated"
    assert [step["id"] for step in walkthrough.json()["steps"]] == ["build", "launch", "logs", "stop"]
    assert client.get("/health").json()["mode"] == "read-only"
    assert client.post("/api/walkthrough").status_code == 405
    assert client.post("/api/projects/1/builds").status_code == 404
    assert client.post("/api/auth/register").status_code == 404
