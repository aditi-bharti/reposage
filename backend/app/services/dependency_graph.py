import re
from collections import defaultdict
from dataclasses import dataclass
from pathlib import PurePosixPath

import networkx as nx

from app.services.code_parser import PARSERS

PACKAGE = re.compile(r"^\s*package\s+([\w.]+)\s*;", re.MULTILINE)


@dataclass
class FileInfo:
    path: str          # e.g. src/flask/app.py
    language: str      # python or java
    source: str        # the text of the file
    is_test: bool = False


def _text(node) -> str:
    return node.text.decode("utf-8", errors="replace")


def _join(*parts: str) -> str:
    return "/".join(p for p in parts if p and p != ".")


# ---------------------------------------------------------------- reading imports


def python_imports(source: str) -> list[tuple[int, str, list[str]]]:
    """Returns (level, module, names) for every import statement.
    level is the number of leading dots: 0 for normal imports, 1 for 'from . import x'."""
    tree = PARSERS["python"].parse(source.encode("utf-8"))
    results = []
    stack = [tree.root_node]
    while stack:
        node = stack.pop()
        if node.type == "import_statement":
            for child in node.children:
                if child.type == "dotted_name":
                    results.append((0, _text(child), []))
                elif child.type == "aliased_import":
                    name = child.child_by_field_name("name")
                    if name is not None:
                        results.append((0, _text(name), []))
        elif node.type == "import_from_statement":
            module_node = node.child_by_field_name("module_name")
            level, module = 0, ""
            if module_node is not None:
                if module_node.type == "relative_import":
                    for c in module_node.children:
                        if c.type == "import_prefix":
                            level = len(_text(c))
                        elif c.type == "dotted_name":
                            module = _text(c)
                else:
                    module = _text(module_node)
            names = []
            for c in node.children_by_field_name("name"):
                if c.type == "dotted_name":
                    names.append(_text(c))
                elif c.type == "aliased_import":
                    n = c.child_by_field_name("name")
                    if n is not None:
                        names.append(_text(n))
            results.append((level, module, names))
        else:
            stack.extend(node.children)
    return results


def java_info(source: str) -> tuple[list[tuple[str, bool]], set[str]]:
    """Returns (imports, used_names). Each import is (name, is_wildcard).
    used_names are the class-like names the code really uses (comments are ignored)."""
    tree = PARSERS["java"].parse(source.encode("utf-8"))
    imports, used = [], set()
    stack = [tree.root_node]
    while stack:
        node = stack.pop()
        if node.type == "import_declaration":
            raw = _text(node)
            raw = re.sub(r"^\s*import\s+(static\s+)?", "", raw).rstrip().rstrip(";").strip()
            wildcard = raw.endswith(".*")
            imports.append((raw[:-2] if wildcard else raw, wildcard))
        elif node.type == "package_declaration":
            continue
        elif node.type == "type_identifier":
            used.add(_text(node))
        elif node.type == "identifier":
            name = _text(node)
            if name[:1].isupper():
                used.add(name)
        stack.extend(node.children)
    return imports, used


# ---------------------------------------------------------------- finding the target file


def _closest(importer: str, candidates: list[str]) -> str:
    """When a name matches several files, pick the one nearest to the importing file."""
    def shared(a: str, b: str) -> int:
        n = 0
        for x, y in zip(PurePosixPath(a).parent.parts, PurePosixPath(b).parent.parts):
            if x != y:
                break
            n += 1
        return n

    return max(candidates, key=lambda c: (shared(importer, c), -len(c)))


def _python_module_index(paths: list[str]) -> dict[str, list[str]]:
    """Maps a module name such as flask.app to the file path(s) that define it."""
    pathset = set(paths)
    index: dict[str, list[str]] = defaultdict(list)
    for p in paths:
        parts = list(PurePosixPath(p).with_suffix("").parts)
        stem, dirs = parts[-1], parts[:-1]

        k = 0  # how many folders, counted from the innermost, are packages
        while k < len(dirs) and _join(*dirs[: len(dirs) - k], "__init__.py") in pathset:
            k += 1
        names = set()
        short = dirs[len(dirs) - k :] + ([] if stem == "__init__" else [stem])
        if short:
            names.add(".".join(short))
        full = dirs + ([] if stem == "__init__" else [stem])
        if full:
            names.add(".".join(full))
        for n in names:
            if p not in index[n]:
                index[n].append(p)
    return index


def _java_index(files: list[FileInfo]):
    fqn_to_path: dict[str, str] = {}
    package_files: dict[str, list[str]] = defaultdict(list)
    package_of: dict[str, str] = {}
    for f in files:
        m = PACKAGE.search(f.source)
        pkg = m.group(1) if m else ""
        stem = PurePosixPath(f.path).stem
        fqn_to_path[f"{pkg}.{stem}" if pkg else stem] = f.path
        package_files[pkg].append(f.path)
        package_of[f.path] = pkg
    return fqn_to_path, package_files, package_of


# ---------------------------------------------------------------- building the edges


def build_edges(files: list[FileInfo]) -> list[tuple[str, str, str]]:
    """Returns (source_path, target_path, kind): the source file depends on the target file."""
    edges: dict[tuple[str, str], str] = {}

    def add(src: str, dst: str, kind: str):
        if src != dst and (src, dst) not in edges:
            edges[(src, dst)] = kind

    # ---- Python
    py_files = [f for f in files if f.language == "python"]
    py_paths = [f.path for f in py_files]
    pathset = set(py_paths)
    index = _python_module_index(py_paths)

    def lookup(name: str, importer: str) -> str | None:
        found = index.get(name)
        return _closest(importer, found) if found else None

    for f in py_files:
        try:
            imports = python_imports(f.source)
        except Exception:
            continue
        for level, module, names in imports:
            if level == 0:
                # import a.b.c  /  from a.b import c
                parts = module.split(".")
                target, resolved = None, ""
                for n in range(len(parts), 0, -1):
                    resolved = ".".join(parts[:n])
                    target = lookup(resolved, f.path)
                    if target:
                        break
                if not target:
                    continue  # an outside library, such as numpy
                if not names:
                    add(f.path, target, "import")
                    continue
                needs_package = False
                for n in names:
                    sub = lookup(f"{resolved}.{n}", f.path) if resolved == module else None
                    if sub:
                        add(f.path, sub, "import")
                    else:
                        needs_package = True
                if needs_package:
                    add(f.path, target, "import")
            else:
                # from . import x  /  from .a import b
                base = PurePosixPath(f.path).parent
                for _ in range(level - 1):
                    base = base.parent
                base_s = str(base)
                m_parts = module.split(".") if module else []

                def module_path(extra: list[str]) -> str | None:
                    for cand in (_join(base_s, *extra) + ".py", _join(base_s, *extra, "__init__.py")):
                        if extra and cand in pathset:
                            return cand
                        if not extra and cand.endswith("__init__.py") and cand in pathset:
                            return cand
                    return None

                if m_parts:
                    target = module_path(m_parts)
                    needs_package = not names
                    for n in names:
                        sub = module_path(m_parts + [n])
                        if sub:
                            add(f.path, sub, "import")
                        else:
                            needs_package = True
                    if target and needs_package:
                        add(f.path, target, "import")
                else:
                    any_found = False
                    for n in names:
                        sub = module_path([n])
                        if sub:
                            add(f.path, sub, "import")
                            any_found = True
                    if not any_found:
                        init = module_path([])
                        if init:
                            add(f.path, init, "import")

    # ---- Java
    java_files = [f for f in files if f.language == "java"]
    if java_files:
        fqn_to_path, package_files, package_of = _java_index(java_files)
        for f in java_files:
            try:
                imports, used = java_info(f.source)
            except Exception:
                continue
            for name, wildcard in imports:
                if wildcard:
                    if name in fqn_to_path:
                        add(f.path, fqn_to_path[name], "import")
                    else:
                        for path in package_files.get(name, []):
                            add(f.path, path, "import")
                    continue
                parts = name.split(".")
                for n in range(len(parts), 0, -1):  # a.b.C.method -> try a.b.C.method, a.b.C, ...
                    target = fqn_to_path.get(".".join(parts[:n]))
                    if target:
                        add(f.path, target, "import")
                        break
            # classes in the same package are used without an import statement
            pkg = package_of[f.path]
            for name in used:
                target = fqn_to_path.get(f"{pkg}.{name}" if pkg else name)
                if target:
                    add(f.path, target, "same-package")

    return [(s, t, k) for (s, t), k in edges.items()]


# ---------------------------------------------------------------- measuring


def graph_metrics(files: list[FileInfo], edges: list[tuple[str, str, str]]) -> dict:
    """Numbers about the graph of production code (test files are left out)."""
    test_paths = {f.path for f in files if f.is_test}
    g = nx.DiGraph()
    for f in files:
        if f.path not in test_paths:
            g.add_node(f.path)
    for s, t, _ in edges:
        if s in g and t in g:
            g.add_edge(s, t)

    try:
        rank = nx.pagerank(g)
    except Exception:
        rank = {n: 0.0 for n in g}

    nodes = {}
    for n in g:
        nodes[n] = {
            "dependencies": g.out_degree(n),               # files this file uses
            "dependents": g.in_degree(n),                  # files that use this file
            "blast_radius": len(nx.ancestors(g, n)),       # files affected, directly or indirectly
            "importance": rank[n],
        }
    cycles = [sorted(c) for c in nx.strongly_connected_components(g) if len(c) > 1]
    return {"nodes": nodes, "cycles": cycles}