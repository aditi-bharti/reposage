from pathlib import Path

from qdrant_client import QdrantClient, models

from app.db import SessionLocal
from app.models import Chunk, SourceFile
from app.services.embeddings import EMBEDDING_SIZE, embed_query, embed_texts

# Qdrant stores its files in this folder: C:\Dev\RepoSage\data\qdrant
QDRANT_PATH = Path(__file__).resolve().parents[3] / "data" / "qdrant"

_client: QdrantClient | None = None


def get_client() -> QdrantClient:
    global _client
    if _client is None:
        QDRANT_PATH.mkdir(parents=True, exist_ok=True)
        _client = QdrantClient(path=str(QDRANT_PATH))
    return _client


def collection_name(repo_id: int) -> str:
    return f"repo_{repo_id}"


def index_repo(repo_id: int) -> int:
    """Turns every stored chunk of a repository into a fingerprint and saves it in Qdrant."""
    client = get_client()
    name = collection_name(repo_id)

    # Start fresh, so indexing twice never creates duplicates
    if client.collection_exists(name):
        client.delete_collection(name)
    client.create_collection(
        name,
        vectors_config=models.VectorParams(size=EMBEDDING_SIZE, distance=models.Distance.COSINE),
    )

    with SessionLocal() as db:
        chunks = db.query(Chunk).filter(Chunk.repo_id == repo_id).all()
        test_paths = {
            f.path for f in db.query(SourceFile).filter(SourceFile.repo_id == repo_id) if f.is_test
        }

    batch_size = 64
    for i in range(0, len(chunks), batch_size):
        part = chunks[i : i + batch_size]
        vectors = embed_texts([c.embed_text[:2000] for c in part])
        client.upsert(
            name,
            points=[
                models.PointStruct(
                    id=c.id,
                    vector=vec,
                    payload={
                        "file_path": c.file_path,
                        "name": c.name,
                        "kind": c.kind,
                        "parent": c.parent,
                        "start_line": c.start_line,
                        "end_line": c.end_line,
                        "is_test": c.file_path in test_paths,
                    },
                )
                for c, vec in zip(part, vectors)
            ],
        )
        print(f"  indexed {min(i + batch_size, len(chunks))} / {len(chunks)}")
    return len(chunks)


def search(
    repo_id: int, question: str, k: int = 5, include_tests: bool = False
) -> list[tuple[float, dict]]:
    """Finds the k chunks whose meaning is closest to the question."""
    query_filter = None
    if not include_tests:
        query_filter = models.Filter(
            must_not=[models.FieldCondition(key="is_test", match=models.MatchValue(value=True))]
        )
    result = get_client().query_points(
        collection_name(repo_id),
        query=embed_query(question),
        query_filter=query_filter,
        limit=k,
        with_payload=True,
    )
    return [(point.score, {**point.payload, "id": point.id}) for point in result.points]