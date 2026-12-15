import csv
import json
import pickle
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))  # lets this script use the backend's code

from qdrant_client import QdrantClient, models  # noqa: E402

from app.db import SessionLocal  # noqa: E402
from app.models import Chunk, Repository, SourceFile  # noqa: E402
from app.services.chunker import fixed_size_chunks  # noqa: E402
from app.services.embeddings import EMBEDDING_SIZE, embed_query, embed_texts  # noqa: E402
from app.services.keyword_search import KeywordIndex, reciprocal_rank_fusion  # noqa: E402
from app.services.repo_cloner import REPOS_DIR, repo_folder_name  # noqa: E402

CACHE_FILE = ROOT / "data" / "eval_embeddings.pkl"
RESULTS_FILE = ROOT / "eval" / "results" / "retrieval_results.csv"
BY_REPO_FILE = ROOT / "eval" / "results" / "retrieval_by_repo.csv"
KS = (1, 3, 5)

NAMES = [
    "fixed-size chunks, vector search",
    "function chunks, vector search",
    "function chunks, no test files, vector search",
    "function chunks, no test files, hybrid search",
]
BEST = NAMES[2]

cache = pickle.loads(CACHE_FILE.read_bytes()) if CACHE_FILE.exists() else {}


def embed_cached(texts):
    """Embeds texts, remembering the results so later runs are fast."""
    missing = [t for t in dict.fromkeys(texts) if t not in cache]
    for i in range(0, len(missing), 64):
        part = missing[i : i + 64]
        for text, vec in zip(part, embed_texts([t[:2000] for t in part])):
            cache[text] = vec
        print(f"    embedded {min(i + 64, len(missing))} / {len(missing)} new pieces")
    CACHE_FILE.write_bytes(pickle.dumps(cache))
    return [cache[t] for t in texts]


def load_repo(url):
    with SessionLocal() as db:
        repo = db.query(Repository).filter_by(url=url).first()
        if repo is None or repo.status != "done":
            return None
        smart = [(c.file_path, c.embed_text) for c in db.query(Chunk).filter_by(repo_id=repo.id)]
        source_files = db.query(SourceFile).filter_by(repo_id=repo.id).all()
        files = [f.path for f in source_files]
        test_paths = {f.path for f in source_files if f.is_test}

    folder = REPOS_DIR / repo_folder_name(url)
    baseline = []
    for path in files:
        text = (folder / path).read_text(encoding="utf-8")
        language = "python" if path.endswith(".py") else "java"
        for c in fixed_size_chunks(text, path, language):
            baseline.append((c.file_path, c.embed_text))
    return smart, baseline, set(files), test_paths


def build_index(items):
    # An in-memory index, so this script never touches the backend's own data
    client = QdrantClient(":memory:")
    client.create_collection(
        "eval",
        vectors_config=models.VectorParams(size=EMBEDDING_SIZE, distance=models.Distance.COSINE),
    )
    vectors = embed_cached([text for _, text in items])
    points = [
        models.PointStruct(id=i, vector=vec, payload={"file_path": path})
        for i, ((path, _), vec) in enumerate(zip(items, vectors))
    ]
    for i in range(0, len(points), 256):
        client.upsert("eval", points=points[i : i + 256])
    return client


def ranked_files(client, keyword, items, question, mode, k=5):
    vector_hits = client.query_points(
        "eval", query=embed_query(question), limit=30 if mode == "hybrid" else k, with_payload=True
    ).points
    if mode == "vector":
        return [p.payload["file_path"] for p in vector_hits]
    fused = reciprocal_rank_fusion([[p.id for p in vector_hits], keyword.top(question, 30)])[:k]
    return [items[i][0] for i in fused]


def short(url):
    return url.rstrip("/").split("/")[-1]


def main():
    questions = json.loads((ROOT / "eval" / "questions.json").read_text(encoding="utf-8"))
    by_repo = defaultdict(list)
    for q in questions:
        by_repo[q["repo"]].append(q)

    hits = {name: {k: 0 for k in KS} for name in NAMES}
    repo_hits = defaultdict(lambda: {name: {k: 0 for k in KS} for name in NAMES})
    repo_total = {}
    misses = []
    total = 0

    for url, qs in by_repo.items():
        data = load_repo(url)
        if data is None:
            print(f"Skipping {url}: it has not been analyzed yet.")
            continue
        smart, baseline, known, test_paths = data
        smart_no_tests = [(p, t) for p, t in smart if p not in test_paths]

        for q in qs:
            for f in q["expected_files"]:
                if f not in known:
                    print(f"WARNING: expected file not found in {url}: {f}")

        setups = [
            (NAMES[0], baseline, "vector"),
            (NAMES[1], smart, "vector"),
            (NAMES[2], smart_no_tests, "vector"),
            (NAMES[3], smart_no_tests, "hybrid"),
        ]
        built = {}
        for name, items, mode in setups:
            if id(items) not in built:
                print(f"  building index for: {short(url)}: {name} ({len(items)} pieces)")
                built[id(items)] = (build_index(items), KeywordIndex([t for _, t in items]))
            client, keyword = built[id(items)]

            for q in qs:
                found = ranked_files(client, keyword, items, q["question"], mode)
                expected = set(q["expected_files"])
                for k in KS:
                    if any(f in expected for f in found[:k]):
                        hits[name][k] += 1
                        repo_hits[url][name][k] += 1
                if name == BEST and not any(f in expected for f in found):
                    misses.append((short(url), q["question"], sorted(expected)[:2], found[:3]))
        repo_total[url] = len(qs)
        total += len(qs)

    if total == 0:
        print("No questions could be evaluated.")
        return

    print(f"\nQuestions: {total}\n")
    print(f"{'Setup':<50}" + "".join(f"hit@{k:<6}" for k in KS))
    rows = []
    for name in NAMES:
        pct = [100 * hits[name][k] / total for k in KS]
        print(f"{name:<50}" + "".join(f"{p:>5.0f}%   " for p in pct))
        rows.append([name, total] + [round(p, 1) for p in pct])

    print("\nBy repository (correct / questions):")
    by_repo_rows = []
    for k in (1, 5):
        print(f"\n  hit@{k}")
        for name in NAMES:
            cells = [
                f"{short(u)} {repo_hits[u][name][k]}/{repo_total[u]}" for u in repo_total
            ]
            print(f"  {name:<48}" + "   ".join(cells))
            for u in repo_total:
                by_repo_rows.append([name, short(u), k, repo_hits[u][name][k], repo_total[u]])

    RESULTS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with RESULTS_FILE.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh)
        writer.writerow(["setup", "questions", "hit@1 %", "hit@3 %", "hit@5 %"])
        writer.writerows(rows)
    with BY_REPO_FILE.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh)
        writer.writerow(["setup", "repository", "k", "correct", "questions"])
        writer.writerows(by_repo_rows)
    print(f"\nSaved to {RESULTS_FILE}")

    if misses:
        print(f"\nQuestions the best setup missed in the top 5 ({BEST}):")
        for repo, question, expected, found in misses:
            print(f"- [{repo}] {question}\n    expected: {expected}\n    found:    {found}")


main()