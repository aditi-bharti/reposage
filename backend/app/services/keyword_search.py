import re

from rank_bm25 import BM25Okapi

IDENTIFIER = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")
CAMEL_PART = re.compile(r"[A-Z]+(?=[A-Z][a-z])|[A-Z]?[a-z]+|[A-Z]+|\d+")


def tokenize(text: str) -> list[str]:
    """Splits text into search words. The name send_static_file becomes
    send_static_file, send, static and file, and camelCase names are split too."""
    tokens = []
    for word in IDENTIFIER.findall(text):
        tokens.append(word.lower())
        for part in word.split("_"):
            for piece in CAMEL_PART.findall(part):
                tokens.append(piece.lower())
    return tokens


class KeywordIndex:
    """Ranks pieces of text by how well their words match the question (BM25)."""

    def __init__(self, texts: list[str]):
        self.bm25 = BM25Okapi([tokenize(t) or ["empty"] for t in texts])

    def top(self, question: str, k: int = 30) -> list[int]:
        scores = self.bm25.get_scores(tokenize(question))
        order = sorted(range(len(scores)), key=lambda i: scores[i], reverse=True)[:k]
        return [i for i in order if scores[i] > 0]


def reciprocal_rank_fusion(rankings: list[list[int]], k: int = 60) -> list[int]:
    """Merges several ranked lists. Items that rank high in several lists win."""
    scores: dict[int, float] = {}
    for ranking in rankings:
        for rank, item in enumerate(ranking):
            scores[item] = scores.get(item, 0.0) + 1.0 / (k + rank + 1)
    return sorted(scores, key=scores.get, reverse=True)