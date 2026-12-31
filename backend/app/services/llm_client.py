import hashlib
import json
import time
from pathlib import Path

from google import genai
from google.genai import types

from app.config import GEMINI_API_KEY, GEMINI_MODEL

# Every answer is saved here, so asking the same question twice costs nothing
CACHE_DIR = Path(__file__).resolve().parents[3] / "data" / "llm_cache"
BACKUP_MODEL = "gemini-flash-lite-latest"

_client = None


class LLMError(Exception):
    pass


def _get_client():
    global _client
    if not GEMINI_API_KEY:
        raise LLMError("GEMINI_API_KEY is missing. Add it to backend/.env")
    if _client is None:
        _client = genai.Client(api_key=GEMINI_API_KEY)
    return _client


def ask_llm(system: str, prompt: str, retries: int = 2) -> str:
    """The only place in RepoSage that talks to the AI. It caches, retries and uses a backup model."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    key = hashlib.sha256(json.dumps([GEMINI_MODEL, system, prompt]).encode()).hexdigest()
    cache_file = CACHE_DIR / f"{key}.txt"
    if cache_file.exists():
        return cache_file.read_text(encoding="utf-8")

    client = _get_client()
    last_error = None
    for model in (GEMINI_MODEL, BACKUP_MODEL):
        for attempt in range(retries):
            try:
                response = client.models.generate_content(
                    model=model,
                    contents=prompt,
                    config=types.GenerateContentConfig(system_instruction=system, temperature=0.2),
                )
                text = response.text or ""
                if text:
                    cache_file.write_text(text, encoding="utf-8")
                return text
            except Exception as exc:
                last_error = exc
                message = str(exc)
                if "PerDay" in message:
                    break  # this model is used up for today, try the next one
                if attempt < retries - 1:
                    time.sleep(20 if "429" in message else 2)

    if "PerDay" in str(last_error):
        raise LLMError("Daily AI limit reached. Try again tomorrow.")
    raise LLMError("The AI service is busy right now. Please try again in a few minutes.")