# RepoSage

Analyzes Python and Java GitHub repositories: chat with citations, dependency graph, bug-risk ranking and pull request checks. Runs locally.

## Features
- Chat with saved history, and semantic search over the code
- Dependency graph with circular dependency warnings, overview and repository comparison
- Bug risk per file with reasons, Fix first list, function risk
- Re-analyze to see how risk scores changed
- Quality dashboard and secrets scan
- Pull request gate (pass, warn, fail) with review
- Generated documentation (saved, with progress and Regenerate) and onboarding guide
- Risk trend chart across analyzed versions
- PDF download for documentation and the risk report
- GitHub Action that comments Pass, Warn or Fail on pull requests

## Stack
FastAPI, SQLite, Qdrant, bge-small, Gemini, Tree-sitter, scikit-learn, XGBoost, SHAP, React, Vite, Tailwind

## Setup (Windows)
Needs Python 3.14, Node.js 22, Git and a Gemini API key.

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Create `backend\.env`:

```
GEMINI_API_KEY=your_key_here
```

Build and run:

```powershell
cd ..\frontend
npm install
npm run build
cd ..\backend
uvicorn app.main:app --port 8000
```

Open http://localhost:8000

## Results
Trained on 33,967 rows from 15 repositories (12.1% buggy).

| Test | PR-AUC | Churn baseline |
| --- | --- | --- |
| Time split, logistic regression (saved model) | 0.394 | 0.331 |
| Leave one repository out, XGBoost average | 0.486 | 0.386 |

Retrieval: hit@5 98.1% on 53 questions (test files excluded).

## Tests

```powershell
cd backend
pip install -r requirements-dev.txt
pytest
```

## Limitations
- Risk scores guide review; they are not proof of bugs.
- The PR gate rates existing files, not the change itself.
- The secrets scan checks only the latest commit.
- No user accounts.