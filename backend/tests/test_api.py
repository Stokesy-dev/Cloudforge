def test_registration_and_duplicate(client):
    payload = {"name":"Ada Lovelace","email":"ada@example.com","password":"password123"}
    assert client.post("/api/auth/register", json=payload).status_code == 201
    assert client.post("/api/auth/register", json=payload).status_code == 409

def test_login_and_me(client):
    client.post("/api/auth/register", json={"name":"Ada Lovelace","email":"ada@example.com","password":"password123"})
    assert client.post("/api/auth/login", json={"email":"ada@example.com","password":"wrongpass"}).status_code == 401
    token = client.post("/api/auth/login", json={"email":"ada@example.com","password":"password123"}).json()["access_token"]
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 200

def test_project_ownership(client, auth_headers):
    response = client.post("/api/projects", headers=auth_headers, json={"name":"Demo","repository_url":"https://github.com/org/repo"})
    assert response.status_code == 201
    project_id = response.json()["id"]
    assert client.get(f"/api/projects/{project_id}", headers=auth_headers).status_code == 200
    assert client.delete(f"/api/projects/{project_id}", headers=auth_headers).status_code == 204

def test_invalid_build_project(client, auth_headers):
    assert client.post("/api/projects/999/builds", headers=auth_headers).status_code == 404

def test_deploy_requires_successful_build(client, auth_headers):
    project = client.post("/api/projects", headers=auth_headers, json={"name":"Demo"}).json()
    response = client.post(f"/api/projects/{project['id']}/deploy", headers=auth_headers, json={"build_id": 1})
    assert response.status_code in (400, 404)


def test_untrusted_projects_and_anonymous_builds_are_blocked(client, auth_headers, monkeypatch):
    from unittest.mock import Mock
    from app.routes import projects

    build = Mock()
    monkeypatch.setattr(projects, "run_build", build)
    payload = {"name": "Untrusted", "repository_url": "https://github.com/other/untrusted"}
    assert client.post("/api/projects", json=payload).status_code == 401
    assert client.post("/api/projects", headers=auth_headers, json=payload).status_code == 403
    payload.update(repository_url="https://github.com/org/repo", default_branch="unknown")
    assert client.post("/api/projects", headers=auth_headers, json=payload).status_code == 403
    empty = client.post("/api/projects", headers=auth_headers, json={"name": "Draft"}).json()["id"]
    assert client.post(f"/api/projects/{empty}/builds").status_code == 401
    assert client.post(f"/api/projects/{empty}/builds", headers=auth_headers).status_code == 403
    build.assert_not_called()


def test_owned_workflow_and_docker_service_errors(client, auth_headers, monkeypatch):
    from app.models.entities import BuildStatus
    from app.routes import operations, projects
    from app.services.docker_service import CommandResult

    def finish_build(db, project, build):
        build.status = BuildStatus.SUCCESS
        build.image_name = "cloudforge/project-test"
        build.image_tag = "test"
        build.logs = "Image built"
        db.commit()
        db.refresh(build)
        return build

    monkeypatch.setattr(projects, "run_build", finish_build)
    monkeypatch.setattr(projects, "start_container", lambda *args: CommandResult(True, "", "test-container"))
    monkeypatch.setattr(operations, "container_logs", lambda *args: CommandResult(True, "Service ready"))
    monkeypatch.setattr(operations, "stop_container", lambda *args: CommandResult(False, "Engine unavailable"))
    project = client.post("/api/projects", headers=auth_headers, json={
        "name": "Trusted", "repository_url": "https://github.com/org/repo",
    }).json()["id"]
    build = client.post(f"/api/projects/{project}/builds", headers=auth_headers).json()
    deployed = client.post(f"/api/projects/{project}/deploy", headers=auth_headers, json={"build_id": build["id"]})
    assert deployed.status_code == 201
    deployment_id = deployed.json()["id"]
    assert deployed.json()["status"] == "RUNNING"
    assert client.get(f"/api/deployments/{deployment_id}/logs", headers=auth_headers).json()["logs"] == "Service ready"

    client.post("/api/auth/register", json={"name": "Other", "email": "other@example.com", "password": "password123"})
    token = client.post("/api/auth/login", json={"email": "other@example.com", "password": "password123"}).json()["access_token"]
    stranger = {"Authorization": f"Bearer {token}"}
    assert client.post(f"/api/projects/{project}/builds", headers=stranger).status_code == 404
    assert client.get(f"/api/builds/{build['id']}/logs", headers=stranger).status_code == 404
    assert client.get(f"/api/deployments/{deployment_id}/logs", headers=stranger).status_code == 404
    assert client.post(f"/api/deployments/{deployment_id}/stop", headers=stranger).status_code == 404

    stop_path = f"/api/deployments/{deployment_id}/stop"
    assert client.post(stop_path, headers=auth_headers).status_code == 502
    assert client.get(f"/api/deployments/{deployment_id}", headers=auth_headers).json()["status"] == "RUNNING"
    monkeypatch.setattr(operations, "stop_container", lambda *args: CommandResult(True, "Removed"))
    for _ in range(2):
        assert client.post(stop_path, headers=auth_headers).json()["status"] == "STOPPED"

    monkeypatch.setattr(projects, "start_container", lambda *args: CommandResult(False, "Engine unavailable"))
    failed_launch = client.post(f"/api/projects/{project}/deploy", headers=auth_headers, json={"build_id": build["id"]})
    assert failed_launch.status_code == 502
    assert client.get(f"/api/projects/{project}/deployments", headers=auth_headers).json()[0]["status"] == "FAILED"


def test_git_timeout_is_recorded_as_failed(client, auth_headers, monkeypatch):
    import subprocess
    from app.services import build_service

    def timeout(*args, **kwargs):
        raise subprocess.TimeoutExpired("git clone", 180)

    monkeypatch.setattr(build_service.subprocess, "run", timeout)
    project = client.post("/api/projects", headers=auth_headers, json={
        "name": "Trusted", "repository_url": "https://github.com/org/repo",
    }).json()["id"]
    result = client.post(f"/api/projects/{project}/builds", headers=auth_headers)
    assert result.status_code == 201
    assert result.json()["status"] == "FAILED"
    assert "timed out" in result.json()["logs"]
