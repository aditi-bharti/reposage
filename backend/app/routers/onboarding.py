from fastapi import APIRouter, HTTPException

from app.services.generated_store import saved_or_generate
from app.services.llm_client import LLMError
from app.services.onboarding import generate_onboarding

router = APIRouter(prefix="/onboarding", tags=["onboarding"])


@router.get("/{repo_id}")
def get_onboarding(repo_id: int, refresh: bool = False):
    try:
        text = saved_or_generate(repo_id, "onboarding", refresh, generate_onboarding)
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    if text is None:
        raise HTTPException(status_code=404, detail="Repository not found.")
    return {"markdown": text}