from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.routers import (
    chat,
    documentation,
    fixfirst,
    functionrisk,
    graph,
    onboarding,
    overview,
    pulls,
    quality,
    repos,
    risk,
    search,
    secretscan,
)

app = FastAPI(title="RepoSage API")

# Allows the website (which runs on port 5173) to talk to this server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(repos.router)
app.include_router(chat.router)
app.include_router(graph.router)
app.include_router(quality.router)
app.include_router(risk.router)
app.include_router(pulls.router)
app.include_router(documentation.router)
app.include_router(overview.router)
app.include_router(fixfirst.router)
app.include_router(functionrisk.router)
app.include_router(onboarding.router)
app.include_router(search.router)
app.include_router(secretscan.router)

@app.get("/health")
def health():
    return {"status": "ok"}


# Serve the built website (only exists after `npm run build` or inside Docker)
DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}")
    def website(path: str):
        file = (DIST / path).resolve()
        if path and file.is_file() and file.is_relative_to(DIST.resolve()):
            return FileResponse(file)
        return FileResponse(DIST / "index.html")
# test
