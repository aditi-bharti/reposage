from collections import Counter

from app.services.chunker import fixed_size_chunks, make_chunks
from app.services.file_scanner import scan_repo
from app.services.repo_cloner import clone_or_update

folder = clone_or_update("https://github.com/pallets/flask")
files = scan_repo(folder)

smart, baseline = [], []
for f in files:
    text = (folder / f.path).read_text(encoding="utf-8")
    smart += make_chunks(text, f.path, f.language)
    baseline += fixed_size_chunks(text, f.path, f.language)

print("Smart chunks:", len(smart), dict(Counter(c.kind for c in smart)))
print("Baseline chunks:", len(baseline))

example = next(c for c in smart if c.name == "get_send_file_max_age")
print("\nExample chunk (this is the text that will be searched):\n")
print(example.embed_text[:600])