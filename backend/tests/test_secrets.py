from app.routers.secretscan import scan_folder

# Fake values are built in pieces so this file does not look like a real leak
AWS_KEY = "AKIA" + "A" * 16
PASSWORD = "s3cret" + "Pa55word"


def test_finds_secrets_and_masks_them(tmp_path):
    (tmp_path / "config.py").write_text(f'key = "{AWS_KEY}"\npassword = "{PASSWORD}"\n')
    findings, scanned = scan_folder(tmp_path)
    assert scanned == 1
    assert [f["rule"] for f in findings] == ["AWS access key", "Hardcoded credential"]
    assert [f["line"] for f in findings] == [1, 2]
    assert findings[0]["preview"] == "AKIA" + "*" * 8


def test_ignores_placeholders(tmp_path):
    (tmp_path / "config.py").write_text('password = "changeme123"\ntoken = "your_token_here"\n')
    findings, _ = scan_folder(tmp_path)
    assert findings == []


def test_skips_dependency_folders(tmp_path):
    (tmp_path / "node_modules").mkdir()
    (tmp_path / "node_modules" / "a.js").write_text(f'const k = "{AWS_KEY}";')
    findings, scanned = scan_folder(tmp_path)
    assert findings == []
    assert scanned == 0


def test_lists_test_files_last(tmp_path):
    (tmp_path / "tests").mkdir()
    (tmp_path / "tests" / "a.py").write_text(f'key = "{AWS_KEY}"')
    (tmp_path / "z.py").write_text(f'key = "{AWS_KEY}"')
    findings, _ = scan_folder(tmp_path)
    assert [f["path"] for f in findings] == ["z.py", "tests/a.py"]
    assert [f["in_test"] for f in findings] == [False, True]
