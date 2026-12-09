from functools import lru_cache

from sentence_transformers import SentenceTransformer

MODEL_NAME = "BAAI/bge-small-en-v1.5"
EMBEDDING_SIZE = 384
# This model works better when a search question starts with this sentence
QUERY_PREFIX = "Represent this sentence for searching relevant passages: "


@lru_cache(maxsize=1)
def _model() -> SentenceTransformer:
    # Loaded once, then reused. The first time, it downloads about 130 MB.
    return SentenceTransformer(MODEL_NAME)


def embed_texts(texts: list[str], batch_size: int = 32) -> list[list[float]]:
    """Turns pieces of text into lists of numbers (their 'meaning fingerprints')."""
    vectors = _model().encode(
        texts, batch_size=batch_size, normalize_embeddings=True, show_progress_bar=False
    )
    return vectors.tolist()


def embed_query(question: str) -> list[float]:
    return embed_texts([QUERY_PREFIX + question])[0]