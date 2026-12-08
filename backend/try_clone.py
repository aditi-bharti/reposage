from app.services.repo_cloner import clone_or_update

folder = clone_or_update("https://github.com/pallets/flask")
print("Downloaded to:", folder)
print("Python files found:", len(list(folder.rglob("*.py"))))