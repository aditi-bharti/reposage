from dataclasses import dataclass

import tree_sitter_java
import tree_sitter_python
from tree_sitter import Language, Parser

# One reader per language
PARSERS = {
    "python": Parser(Language(tree_sitter_python.language())),
    "java": Parser(Language(tree_sitter_java.language())),
}

# The names Tree-sitter uses for the things we want to find
CLASS_TYPES = {
    "python": {"class_definition"},
    "java": {
        "class_declaration",
        "interface_declaration",
        "enum_declaration",
        "record_declaration",
    },
}
FUNCTION_TYPES = {
    "python": {"function_definition"},
    "java": {"method_declaration", "constructor_declaration"},
}


@dataclass
class Symbol:
    name: str          # e.g. route
    kind: str          # function, method or class
    start_line: int    # first line, counting from 1
    end_line: int      # last line
    parent: str | None # the class it belongs to, if any
    code: str          # the full source code of this piece


def extract_symbols(source: str, language: str) -> list[Symbol]:
    """Reads source code and returns every function, method and class in it."""
    data = source.encode("utf-8")
    tree = PARSERS[language].parse(data)
    symbols: list[Symbol] = []
    _walk(tree.root_node, language, data, None, symbols)
    return symbols


def _walk(node, language, data, parent, symbols):
    for child in node.children:
        if child.type in CLASS_TYPES[language]:
            name = _name(child)
            symbols.append(_make(child, name, "class", parent, data))
            _walk(child, language, data, name, symbols)  # look inside for methods
        elif child.type in FUNCTION_TYPES[language]:
            kind = "method" if parent else "function"
            symbols.append(_make(child, _name(child), kind, parent, data))
            # we do not look inside functions, so inner helpers stay part of their parent
        else:
            _walk(child, language, data, parent, symbols)


def _name(node) -> str:
    name_node = node.child_by_field_name("name")
    return name_node.text.decode("utf-8") if name_node else "<anonymous>"


def _make(node, name, kind, parent, data) -> Symbol:
    return Symbol(
        name=name,
        kind=kind,
        start_line=node.start_point[0] + 1,  # Tree-sitter counts from 0, humans from 1
        end_line=node.end_point[0] + 1,
        parent=parent,
        code=data[node.start_byte : node.end_byte].decode("utf-8", errors="replace"),
    )