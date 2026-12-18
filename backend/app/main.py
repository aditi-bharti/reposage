from pathlib import Path

from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import chat, documentation, graph, pulls, quality, repos, risk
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


@app.get("/health")
def health():
    return {"status": "ok"}