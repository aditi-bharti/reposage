import time
from collections import Counter

from app.services.dependency_graph import FileInfo, build_edges, graph_metrics
from app.services.file_scanner import scan_repo
from app.services.repo_cloner import REPOS_DIR, repo_folder_name

# ---- Part 1: a tiny project where we know the right answer
SAMPLE = {
    "pkg/__init__.py": "from .core import run\n",
    "pkg/core.py": "from . import helpers\nfrom .models import User\nimport os\n",
    "pkg/helpers.py": "import json\n",
    "pkg/models.py": "class User: pass\n",
    "main.py": "import pkg.core\nfrom pkg import helpers\nfrom pkg.models import User\n",
    "tests/test_core.py": "from pkg.core import run\n",
    "src/main/java/com/acme/App.java": "package com.acme;\nimport com.acme.util.Strings;\nimport com.acme.model.*;\npublic class App { Strings s; User u; Helper h; }\n",
    "src/main/java/com/acme/Helper.java": "package com.acme;\n// App is the entry point\npublic class Helper {}\n",
    "src/main/java/com/acme/util/Strings.java": "package com.acme.util;\npublic class Strings {}\n",
    "src/main/java/com/acme/model/User.java": "package com.acme.model;\npublic class User {}\n",
}
EXPECTED = {
    ("pkg/__init__.py", "pkg/core.py"),
    ("pkg/core.py", "pkg/helpers.py"),
    ("pkg/core.py", "pkg/models.py"),
    ("main.py", "pkg/core.py"),
    ("main.py", "pkg/helpers.py"),
    ("main.py", "pkg/models.py"),
    ("tests/test_core.py", "pkg/core.py"),
    ("src/main/java/com/acme/App.java", "src/main/java/com/acme/util/Strings.java"),
    ("src/main/java/com/acme/App.java", "src/main/java/com/acme/model/User.java"),
    ("src/main/java/com/acme/App.java", "src/main/java/com/acme/Helper.java"),
}

sample_files = [
    FileInfo(p, "python" if p.endswith(".py") else "java", s, p.startswith("tests/"))
    for p, s in SAMPLE.items()
]
got = {(s, t) for s, t, _ in build_edges(sample_files)}
print("SAMPLE PROJECT")
print("  missing edges:   ", sorted(EXPECTED - got) or "none")
print("  unexpected edges:", sorted(got - EXPECTED) or "none")
print("  RESULT:", "PASS" if got == EXPECTED else "FAIL")

# ---- Part 2: the real projects you downloaded
for url in [
    "https://github.com/pallets/flask",
    "https://github.com/psf/requests",
    "https://github.com/google/gson",
]:
    folder = REPOS_DIR / repo_folder_name(url)
    if not folder.exists():
        print(f"\nSkipping {url}: not downloaded yet")
        continue
    scanned = scan_repo(folder)
    files = [
        FileInfo(f.path, f.language, (folder / f.path).read_text(encoding="utf-8"), f.is_test)
        for f in scanned
    ]
    started = time.time()
    edges = build_edges(files)
    metrics = graph_metrics(files, edges)
    kinds = dict(Counter(k for _, _, k in edges))
    print(f"\n{url.split('/')[-1].upper()}: {len(files)} files, {len(edges)} edges {kinds}, "
          f"{len(metrics['cycles'])} circular groups, {time.time() - started:.1f}s")
    top = sorted(metrics["nodes"].items(), key=lambda kv: -kv[1]["dependents"])[:6]
    print("  most depended-on files:")
    for path, m in top:
        print(f"    {m['dependents']:>3} dependents, affects {m['blast_radius']:>3} files   {path}")