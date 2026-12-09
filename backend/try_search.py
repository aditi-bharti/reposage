from app.db import SessionLocal
from app.models import Repository
from app.services.vector_store import index_repo, search

with SessionLocal() as db:
    repo = db.query(Repository).filter_by(url="https://github.com/pallets/flask").first()
repo_id = repo.id

print("Indexing... (the first run downloads the model, so be patient)")
count = index_repo(repo_id)
print(f"Indexed {count} chunks\n")

questions = [
    "How does Flask serve static files?",
    "Where are error handlers registered?",
    "How is the application configuration loaded?",
]
for q in questions:
    print("Q:", q)
    for score, p in search(repo_id, q, k=5):
        owner = f"{p['parent']}." if p["parent"] else ""
        print(f"  {score:.2f}  {p['file_path']}:{p['start_line']}-{p['end_line']}  {owner}{p['name']}")
    print()