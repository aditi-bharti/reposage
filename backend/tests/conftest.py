from pathlib import Path

# the database and vector store folders must exist before the app is imported
(Path(__file__).resolve().parents[2] / "data").mkdir(exist_ok=True)