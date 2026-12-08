from app.services.code_parser import extract_symbols
from app.services.file_scanner import scan_repo
from app.services.repo_cloner import clone_or_update

folder = clone_or_update("https://github.com/pallets/flask")
files = scan_repo(folder)

# 1) Look at one file closely
target = folder / "src" / "flask" / "app.py"
symbols = extract_symbols(target.read_text(encoding="utf-8"), "python")
print(f"{target.name}: {len(symbols)} symbols")
for s in symbols[:12]:
    owner = f"{s.parent}." if s.parent else ""
    print(f"  {s.kind:<8} {owner}{s.name}  (lines {s.start_line}-{s.end_line})")

# 2) Read the whole project
total = 0
for f in files:
    text = (folder / f.path).read_text(encoding="utf-8")
    total += len(extract_symbols(text, f.language))
print(f"\nWhole project: {total} functions, methods and classes in {len(files)} files")