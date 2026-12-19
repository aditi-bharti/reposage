from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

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


@app.get("/health")
def health():
    return {"status": "ok"}