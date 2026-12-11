import re

from app.db import SessionLocal
from app.models import Chunk
from app.services.llm_client import ask_llm
from app.services.vector_store import search

SYSTEM_PROMPT = """You are RepoSage, an assistant that answers questions about a software repository.
Rules:
1. Use ONLY the code excerpts provided. If they do not contain the answer, say you could not find it in the repository.
2. Support every claim with a citation in square brackets, copied exactly from the excerpt header, for example [src/app.py:10-42].
3. Be concise and specific. Explain in plain English and name the functions or classes involved.
4. Never invent files, functions or line numbers."""

CITATION = re.compile(r"\[([^\[\]:]+):(\d+)-(\d+)\]")


def answer_question(repo_id: int, question: str, k: int = 6, include_tests: bool = False) -> dict:
    hits = search(repo_id, question, k=k, include_tests=include_tests)
    ids = [payload["id"] for _, payload in hits]

    with SessionLocal() as db:
        rows = {c.id: c for c in db.query(Chunk).filter(Chunk.id.in_(ids)).all()}

    sources, blocks = [], []
    for score, payload in hits:
        chunk = rows.get(payload["id"])
        if chunk is None:
            continue
        ref = f"{chunk.file_path}:{chunk.start_line}-{chunk.end_line}"
        blocks.append(f"### [{ref}] ({chunk.kind} {chunk.name})\n{chunk.code[:3000]}")
        sources.append(
            {
                "id": chunk.id,
                "file_path": chunk.file_path,
                "name": chunk.name,
                "kind": chunk.kind,
                "parent": chunk.parent,
                "start_line": chunk.start_line,
                "end_line": chunk.end_line,
                "score": round(score, 3),
                "code": chunk.code[:3000],
            }
        )

    if not sources:
        return {"answer": "I could not find anything relevant in this repository.", "sources": []}

    prompt = "Code excerpts:\n\n" + "\n\n".join(blocks) + f"\n\nQuestion: {question}"
    answer = ask_llm(SYSTEM_PROMPT, prompt)

    # Safety check: remove any citation that does not match one of the excerpts we sent
    valid = {(s["file_path"], s["start_line"], s["end_line"]) for s in sources}

    def keep_if_real(match):
        key = (match.group(1), int(match.group(2)), int(match.group(3)))
        return match.group(0) if key in valid else ""

    answer = CITATION.sub(keep_if_real, answer).strip()
    return {"answer": answer, "sources": sources}