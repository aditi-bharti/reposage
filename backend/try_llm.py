from app.config import GEMINI_MODEL
from app.services.llm_client import ask_llm

print("Model:", GEMINI_MODEL)
answer = ask_llm(
    "You are a helpful assistant. Answer in one short sentence.",
    "What is a Python function?",
)
print(answer)