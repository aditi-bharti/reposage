from collections import Counter

from app.services.file_scanner import scan_repo
from app.services.repo_cloner import clone_or_update

folder = clone_or_update("https://github.com/pallets/flask")
files = scan_repo(folder)

print("Source files:", len(files))
print("By language:", dict(Counter(f.language for f in files)))
print("Test files:", sum(f.is_test for f in files))
print("Biggest files:")
for f in sorted(files, key=lambda f: f.lines, reverse=True)[:5]:
    print(f"  {f.lines:>5} lines  {f.path}")