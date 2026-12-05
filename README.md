# CloudForge

CloudForge is a lightweight developer PaaS for trusted local development. It registers users, manages owned projects, connects GitHub repositories, builds Docker images, starts local containers, and records build/deployment logs.

## Architecture

```text
React Dashboard
       |
       v
FastAPI REST API ---- MySQL
       |
  +----+-----+
  |          |
 GitHub    Docker Engine
```

Builds use the host Docker socket and should only target repositories trusted by the operator. This project tracks local Docker deployments; it does not claim Kubernetes or cloud deployment.

## Features

- JWT authentication with bcrypt password hashing
- Per-user project ownership enforcement
- Operator-approved GitHub repositories and branches
- Git clone and Dockerfile detection
- Docker image build output persisted to MySQL
- Local container deployment, stop, and logs
- Alembic migration and CI workflows
- Responsive React dashboard

## Tech stack and structure

Python 3.12, FastAPI, SQLAlchemy 2, MySQL 8, Alembic, React, Vite, Docker Compose, Pytest. `backend/app/` is split into core configuration/security, ORM models, Pydantic schemas, routes, and services. `frontend/src/` contains the dashboard.

## Run locally

Use Docker Desktop or Engine with Compose and a trusted GitHub repository whose Dockerfile exposes port 8000. Set the local secret and explicitly approve each repository and branch before opening the dashboard.

```bash
cp .env.example .env
# Put a generated random secret in JWT_SECRET_KEY in .env.
openssl rand -hex 32
# Set TRUSTED_REPOSITORIES in .env to approved owner/repo@branch entries.
docker compose up --build
```

The Compose frontend is at [localhost:5173](http://localhost:5173) and the API at [localhost:8000/docs](http://localhost:8000/docs). Both publish to loopback. An empty repository allowlist disables builds and launches. Older projects must satisfy the same allowlist before they can run. Keep access to the dashboard and the host Docker socket local to trusted operators.

Create a local account, add an approved repository and branch, then select **Build image → Launch container → Container logs → Stop container**. Inspect build logs before launching. If you need the host port assigned to a running container, use `docker port <container-name> 8000/tcp`. The host port is loopback-only. A launch or stop error stays visible when Docker is unavailable. Inspect container logs before stopping because Stop removes the container.

## Test and preview

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m pytest -q
```

From the repository root, run `npm --prefix frontend ci` and `npm --prefix frontend run build`. The API tests use an isolated SQLite database. They exercise ownership, repository and branch allowlisting, Git failure, launch and stop failures, and the full lifecycle with simulated Docker responses. Portfolio previews should be read-only screenshots or recordings, with simulated operations labeled where applicable.

## Future improvements

Kubernetes/cloud deployment, a container registry, WebSocket log streaming, GitHub webhooks, horizontal workers, and role-based access control.

## Resume bullets

- Built CloudForge, a FastAPI and React developer PaaS with JWT auth, per-user project isolation, GitHub repository integration, and a MySQL-backed deployment model.
- Implemented safe Git/Docker build orchestration with persisted status, commit SHA, image tags, captured logs, and deterministic cleanup of temporary workspaces.
- Added local Docker deployment lifecycle management, Alembic schema migrations, isolated Pytest API coverage, Docker Compose, and GitHub Actions CI.

## Interview questions

1. Why use JWTs and how would you revoke them?
2. How are project ownership checks enforced?
3. What are the risks of mounting the Docker socket?
4. How would you isolate builds from untrusted repositories?
5. Why use SQLAlchemy sessions per request?
6. How would you move builds to asynchronous workers?
7. How would GitHub webhooks trigger builds securely?
8. What happens if a Docker build times out?
9. How would you stream logs over WebSockets?
10. How would this evolve toward Kubernetes without changing the API contract?

## Public read-only app

The root Dockerfile runs a separate public app on `PORT` (default 10000). React displays the simulated build, launch, logs and stop stages using a read-only FastAPI endpoint. The public image excludes the authenticated project API, Docker CLI, Docker socket and database. The existing Compose setup still runs the trusted local tool.
