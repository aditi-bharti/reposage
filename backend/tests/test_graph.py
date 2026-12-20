from app.services.dependency_graph import FileInfo, build_edges


def edge_set(files):
    return {(s, t) for s, t, _ in build_edges(files)}


def test_python_relative_import():
    files = [
        FileInfo("pkg/__init__.py", "python", ""),
        FileInfo("pkg/a.py", "python", "from . import b\n"),
        FileInfo("pkg/b.py", "python", "x = 1\n"),
    ]
    assert ("pkg/a.py", "pkg/b.py") in edge_set(files)


def test_python_src_layout():
    files = [
        FileInfo("src/requests/__init__.py", "python", ""),
        FileInfo("src/requests/api.py", "python", "import requests.utils\n"),
        FileInfo("src/requests/utils.py", "python", "x = 1\n"),
    ]
    assert ("src/requests/api.py", "src/requests/utils.py") in edge_set(files)


def test_python_external_import_is_ignored():
    files = [FileInfo("app.py", "python", "import numpy\n")]
    assert edge_set(files) == set()


def test_java_same_package_use():
    files = [
        FileInfo("a/Foo.java", "java", "package a;\nclass Foo { Bar b; }\n"),
        FileInfo("a/Bar.java", "java", "package a;\nclass Bar {}\n"),
    ]
    assert ("a/Foo.java", "a/Bar.java") in edge_set(files)


def test_no_self_edges():
    files = [FileInfo("a.py", "python", "import a\n")]
    assert edge_set(files) == set()