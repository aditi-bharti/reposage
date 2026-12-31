import { useState } from "react";
import { useParams } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { searchCode } from "../api";

const EXAMPLES = [
  "where are cookies parsed",
  "retry logic for failed requests",
  "how errors are raised",
];

export default function Search() {
  const { repoId } = useParams();
  const [q, setQ] = useState("");
  const [includeTests, setIncludeTests] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(text) {
    const query = (text ?? q).trim();
    if (query.length < 2) return;
    setQ(query);
    setBusy(true);
    setError("");
    try {
      const d = await searchCode(repoId, query, includeTests);
      setResults(d.results);
    } catch (err) {
      setError(err.message);
      setResults(null);
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e) {
    e.preventDefault();
    run();
  }

  return (
    <>
      <PageHeader title="Semantic search">
        <label className="flex cursor-pointer items-center gap-2 text-[15px] text-muted">
          <input
            type="checkbox"
            checked={includeTests}
            onChange={(e) => setIncludeTests(e.target.checked)}
            className="accent-[#5eead4]"
          />
          Include tests
        </label>
      </PageHeader>
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-6xl space-y-5 px-6 py-6">
          <form onSubmit={onSubmit} className="flex gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Describe what you are looking for"
              className="h-11 flex-1 rounded-lg border border-line-strong bg-surface px-4 text-[15px] outline-none placeholder:text-faint focus:border-accent focus:ring-1 focus:ring-accent"
            />
            <button
              type="submit"
              disabled={busy}
              className="h-11 rounded-lg bg-accent px-5 text-[15px] font-medium transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {busy ? "Searching..." : "Search"}
            </button>
          </form>

          {!results && !error && (
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  onClick={() => run(ex)}
                  className="rounded-md border border-line px-3 py-1.5 text-[14px] text-muted transition-colors hover:border-line-strong hover:text-ink"
                >
                  {ex}
                </button>
              ))}
            </div>
          )}

          {error && <p className="text-[15px] text-danger">{error}</p>}
          {results && results.length === 0 && (
            <p className="text-[15px] text-muted">No matches found.</p>
          )}

          {results &&
            results.map((r, i) => (
              <article
                key={`${r.file}:${r.start_line}`}
                className="fade-up rounded-lg border border-line bg-surface"
                style={{ animationDelay: `${i * 40}ms` }}
              >
                <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
                  <div className="min-w-0">
                    <span className="font-mono text-[15px] font-medium">
                      {r.parent ? `${r.parent}.` : ""}
                      {r.name}
                    </span>
                    <span className="ml-2 text-[14px] text-muted">{r.kind}</span>
                    <div className="truncate font-mono text-[14px] text-muted" title={r.file}>
                      {r.file}:{r.start_line}-{r.end_line}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[14px] tabular-nums text-accent">
                    {(r.score * 100).toFixed(0)}%
                  </span>
                </header>
                <pre className="overflow-x-auto px-4 py-3 font-mono text-[14px] leading-relaxed">
                  {r.snippet}
                  {r.truncated ? "\n..." : ""}
                </pre>
              </article>
            ))}
        </div>
      </div>
    </>
  );
}