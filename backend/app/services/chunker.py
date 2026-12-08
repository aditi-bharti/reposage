from dataclasses import dataclass

from app.services.code_parser import extract_symbols

MAX_CHUNK_LINES = 150   # longer pieces are split in parts
OVERLAP_LINES = 10      # parts share a few lines so nothing is cut in half


@dataclass
class Chunk:
    file_path: str
    language: str
    name: str            # e.g. get_send_file_max_age
    kind: str            # file_header, class, function, method or fixed
    parent: str | None   # the class it belongs to
    start_line: int
    end_line: int
    code: str            # the code itself
    embed_text: str      # the text we will turn into numbers for searching


def _header(file_path, parent, name):
    parts = [f"File: {file_path}"]
    if parent:
        parts.append(f"Class: {parent}")
    parts.append(f"Name: {name}")
    return " | ".join(parts)


def _ranges(start, end):
    """Splits a very long piece into parts of at most MAX_CHUNK_LINES lines."""
    if end - start + 1 <= MAX_CHUNK_LINES:
        return [(start, end)]
    parts, current = [], start
    while current <= end:
        stop = min(current + MAX_CHUNK_LINES - 1, end)
        parts.append((current, stop))
        if stop == end:
            break
        current = stop - OVERLAP_LINES + 1
    return parts


def make_chunks(source: str, file_path: str, language: str) -> list[Chunk]:
    """The smart way: one chunk per function, plus class tops and file headers."""
    lines = source.splitlines()
    symbols = extract_symbols(source, language)
    chunks: list[Chunk] = []

    def add(name, kind, parent, start, end):
        for i, (a, b) in enumerate(_ranges(start, end)):
            code = "\n".join(lines[a - 1 : b])
            label = name if i == 0 else f"{name} (part {i + 1})"
            chunks.append(
                Chunk(
                    file_path, language, label, kind, parent, a, b, code,
                    f"{_header(file_path, parent, label)}\n{code}",
                )
            )

    # 1) The top of the file (imports, comments) before the first function or class
    first = min((s.start_line for s in symbols), default=len(lines) + 1)
    if first > 1 and "\n".join(lines[: first - 1]).strip():
        add("(file header)", "file_header", None, 1, first - 1)

    # 2) Every class and function
    for s in symbols:
        if s.kind == "class":
            # for a class, keep only its top part, because its methods get their own chunks
            member_starts = [
                m.start_line
                for m in symbols
                if m.parent == s.name
                and m.start_line > s.start_line
                and m.end_line <= s.end_line
            ]
            end = (min(member_starts) - 1) if member_starts else s.end_line
            add(s.name, "class", s.parent, s.start_line, max(end, s.start_line))
        else:
            add(s.name, s.kind, s.parent, s.start_line, s.end_line)

    return chunks


def fixed_size_chunks(source, file_path, language, size=60, overlap=10) -> list[Chunk]:
    """The plain way: cut every 60 lines. We keep it only to compare against later."""
    lines = source.splitlines()
    chunks = []
    for start in range(0, max(len(lines), 1), size - overlap):
        part = lines[start : start + size]
        if not "".join(part).strip():
            continue
        a, b = start + 1, start + len(part)
        code = "\n".join(part)
        chunks.append(Chunk(file_path, language, f"lines {a}-{b}", "fixed", None, a, b, code, code))
        if start + size >= len(lines):
            break
    return chunks