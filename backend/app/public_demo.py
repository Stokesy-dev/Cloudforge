"""Read-only public application. The authenticated Docker API is never mounted here."""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

app = FastAPI(title="CloudForge walkthrough", docs_url=None, redoc_url=None)
dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"

STEPS = [
    {"id": "build", "title": "Build image", "status": "Image ready",
     "detail": "CloudForge clones an approved repository and builds its Dockerfile. The build record keeps the image tag and command output.",
     "log": "Reading Dockerfile\nBuilding example service\nTagged cloudforge/example:demo"},
    {"id": "launch", "title": "Launch container", "status": "Container running",
     "detail": "A successful build can become a local deployment. The dashboard tracks the container separately from its image.",
     "log": "Starting container from cloudforge/example:demo\nContainer is running"},
    {"id": "logs", "title": "Inspect logs", "status": "Application ready",
     "detail": "Runtime logs show what the service did after launch. Build logs stay available in their own record.",
     "log": "Example service ready\nGET /health 200"},
    {"id": "stop", "title": "Stop container", "status": "Container stopped",
     "detail": "The deployment record remains after the local container is removed.",
     "log": "Stopping example container\nDeployment marked stopped"},
]


@app.get("/health")
def health():
    return {"status": "ok", "mode": "read-only"}


@app.get("/api/walkthrough")
def walkthrough():
    return {"mode": "simulated", "steps": STEPS}


if (dist / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")


@app.get("/")
def index():
    if not (dist / "index.html").is_file():
        raise HTTPException(503, "Build the public frontend first.")
    return FileResponse(dist / "index.html", media_type="text/html")
