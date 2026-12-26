import hashlib
import json
import time
from pathlib import Path

from google import genai
from google.genai import types

from app.config import GEMINI_API_KEY, GEMINI_MODEL

# Every answer is saved here, so asking the same question twice costs nothing
CACHE_DIR = Path(__file__).resolve().parents[3] / "data" / "llm_cache"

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


def ask_llm(system: str, prompt: str, retries: int = 3) -> str:
    """The only place in RepoSage that talks to the AI. It caches and retries."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    key = hashlib.sha256(json.dumps([GEMINI_MODEL, system, prompt]).encode()).hexdigest()
    cache_file = CACHE_DIR / f"{key}.txt"
    if cache_file.exists():
        return cache_file.read_text(encoding="utf-8")

    last_error = None
    for attempt in range(retries):
        try:
            response = _get_client().models.generate_content(
                model=GEMINI_MODEL,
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
                            raise LLMError("Daily AI limit reached. Try again tomorrow.")
                        time.sleep(20 if "429" in message else 2 ** (attempt + 1))
    raise LLMError(f"The AI service failed after {retries} tries: {last_error}")