import re
from collections import Counter, defaultdict
from dataclasses import dataclass
from pathlib import PurePosixPath

import lizard

WINDOW = 6  # a block of 6 identical lines counts as duplicated code
SKIP_LINE = re.compile(r"^(import |from .+ import |package |@|#|//|/\*|\*|\}|\{|\)|\]|else:?$)")
BUCKETS = [("1-2", 1, 2), ("3-5", 3, 5), ("6-10", 6, 10), ("11-20", 11, 20), ("21+", 21, 10**9)]


@dataclass
class QFile:
    path: str
    language: str
    source: str
    lines: int


def find_duplicates(files: list[QFile]) -> tuple[float, list[dict]]:
    index = defaultdict(list)
    total = 0
    for f in files:
        norm = []
        for raw in f.source.splitlines():
            text = " ".join(raw.split())
            if len(text) < 5 or SKIP_LINE.match(text):
                continue
            norm.append(text)
        total += len(norm)
        for k in range(len(norm) - WINDOW + 1):
            index[hash(tuple(norm[k : k + WINDOW]))].append((f.path, k))

    covered = defaultdict(set)
    pairs = Counter()
    for places in index.values():
        if len(places) < 2:
            continue
        for path, k in places:
            covered[path].update(range(k, k + WINDOW))
        places = places[:8]
        for a in range(len(places)):
            for b in range(a + 1, len(places)):
                pairs[tuple(sorted((places[a][0], places[b][0])))] += 1

    duplicated = sum(len(v) for v in covered.values())
    pct = round(100 * duplicated / total, 1) if total else 0.0
    top = [
        {"a": a, "b": b, "lines": count + WINDOW - 1}
        for (a, b), count in pairs.most_common(10)
    ]
    return pct, top


def grade(score: float) -> str:
    for letter, floor in (("A", 85), ("B", 70), ("C", 55), ("D", 40)):
        if score >= floor:
            return letter
    return "E"


def analyze(files: list[QFile]) -> dict:
    functions, file_rows = [], []
    for f in files:
        try:
            info = lizard.analyze_file.analyze_source_code(f.path, f.source)
        except Exception:
            continue
        ccns = [fn.cyclomatic_complexity for fn in info.function_list]
        file_rows.append(
            {
                "path": f.path,
                "nloc": info.nloc,
                "functions": len(ccns),
                "max_complexity": max(ccns, default=0),
                "avg_complexity": round(sum(ccns) / len(ccns), 1) if ccns else 0,
            }
        )
        for fn in info.function_list:
            functions.append(
                {
                    "name": fn.name,
                    "path": f.path,
                    "line": fn.start_line,
                    "complexity": fn.cyclomatic_complexity,
                    "nloc": fn.nloc,
                    "params": fn.parameter_count,
                }
            )

    n_fn = len(functions)
    complex_share = sum(fn["complexity"] > 10 for fn in functions) / n_fn if n_fn else 0
    long_share = sum(fn["nloc"] > 50 for fn in functions) / n_fn if n_fn else 0
    dup_pct, duplicates = find_duplicates(files)

    # Maintainability score: 100 minus penalties for long functions, complex functions, duplication
    score = (
        100
        - 30 * min(1, long_share / 0.20)
        - 30 * min(1, complex_share / 0.15)
        - 40 * min(1, dup_pct / 20)
    )
    score = round(max(0, score), 1)

    folders = defaultdict(lambda: {"files": 0, "nloc": 0, "ccn_sum": 0, "functions": 0})
    for row in file_rows:
        d = folders[PurePosixPath(row["path"]).parent.as_posix() or "."]
        d["files"] += 1
        d["nloc"] += row["nloc"]
    for fn in functions:
        d = folders[PurePosixPath(fn["path"]).parent.as_posix() or "."]
        d["ccn_sum"] += fn["complexity"]
        d["functions"] += 1
    folder_rows = [
        {
            "folder": name,
            "files": d["files"],
            "nloc": d["nloc"],
            "avg_complexity": round(d["ccn_sum"] / d["functions"], 1) if d["functions"] else 0,
        }
        for name, d in folders.items()
    ]

    histogram = [
        {"label": label, "count": sum(lo <= fn["complexity"] <= hi for fn in functions)}
        for label, lo, hi in BUCKETS
    ]
    return {
        "summary": {
            "files": len(file_rows),
            "nloc": sum(r["nloc"] for r in file_rows),
            "functions": n_fn,
            "avg_complexity": round(sum(fn["complexity"] for fn in functions) / n_fn, 1) if n_fn else 0,
            "max_complexity": max((fn["complexity"] for fn in functions), default=0),
            "complex_functions": sum(fn["complexity"] > 10 for fn in functions),
            "long_functions": sum(fn["nloc"] > 50 for fn in functions),
            "duplication_pct": dup_pct,
            "score": score,
            "grade": grade(score),
        },
        "histogram": histogram,
        "folders": sorted(folder_rows, key=lambda r: -r["nloc"])[:10],
        "hotspots": sorted(functions, key=lambda fn: (-fn["complexity"], -fn["nloc"]))[:15],
        "largest_files": sorted(file_rows, key=lambda r: -r["nloc"])[:10],
        "duplicates": duplicates,
    }