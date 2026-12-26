import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { analyzeRepo, listRepos } from "../api";

const GITHUB_URL = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/;
const IN_PROGRESS = ["queued", "cloning", "scanning", "parsing", "indexing"];

function CountUp({ value }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let frame;
    const start = performance.now();
    const duration = 900;
    const tick = (now) => {
      const p = Math.min((now - start) / duration, 1);
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{shown.toLocaleString()}</>;
}

export default function Home() {
  const navigate = useNavigate();
  const [repos, setRepos] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    try {
      setRepos(await listRepos());
    } catch {
      /* keep the last list */
    } finally {
      setLoaded(true);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const busy = repos.some((r) => IN_PROGRESS.includes(r.status));
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [busy]);

  async function handleSubmit(e) {
    e.preventDefault();
    const value = url.trim().replace(/\/$/, "");
    if (!GITHUB_URL.test(value)) {
      setError("Enter a full repository URL, for example https://github.com/pallets/flask");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      await analyzeRepo(value);
      setUrl("");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const ready = repos.filter((r) => r.status === "done");
  const totalFiles = ready.reduce((n, r) => n + r.files, 0);
  const totalChunks = ready.reduce((n, r) => n + r.chunks, 0);

  const stats = [
    { label: "Repositories", value: repos.length },
    { label: "Ready", value: ready.length },
    { label: "Files indexed", value: totalFiles },
    { label: "Code chunks", value: totalChunks },
  ];

  return (
    <>
      <PageHeader title="Home" />
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-5xl space-y-8 px-6 py-10">
          <section className="fade-up">
            <h2 className="text-3xl font-semibold tracking-tight">
              Understand any codebase in minutes.
            </h2>
            <p className="mt-2 max-w-xl text-[14px] text-muted">
              Ask questions with citations, see dependencies, find risky files, and review pull
              requests.
            </p>
            <form onSubmit={handleSubmit} className="mt-6 flex max-w-2xl gap-2">
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://github.com/owner/repository"
                spellCheck={false}
                className="h-11 flex-1 rounded-lg border border-line-strong bg-surface px-4 font-mono text-[13px] outline-none placeholder:text-faint focus:border-accent focus:ring-1 focus:ring-accent"
              />
              <button
                type="submit"
                disabled={submitting}
                className="h-11 rounded-lg bg-accent px-5 text-[13px] font-medium transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Starting..." : "Analyze"}
              </button>
            </form>
            {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
          </section>

          <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {stats.map((s, i) => (
              <div
                key={s.label}
                className="fade-up rounded-lg border border-line bg-surface p-5"
                style={{ animationDelay: `${80 + i * 70}ms` }}
              >
                <div className="text-xs text-muted">{s.label}</div>
                <div className="mt-2 font-mono text-3xl font-semibold tabular-nums">
                  <CountUp value={s.value} />
                </div>
              </div>
            ))}
          </section>

          <section>
            <h3 className="mb-3 text-sm font-semibold">Recent repositories</h3>
            {!loaded ? (
              <p className="text-[13px] text-muted">Loading...</p>
            ) : repos.length === 0 ? (
              <div className="rounded-lg border border-line bg-surface p-8 text-center text-[13px] text-muted">
                No repositories yet. Paste a GitHub URL above to begin.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {repos.slice(0, 6).map((r, i) => (
                  <div
                    key={r.id}
                    onClick={() => r.status === "done" && navigate(`/repos/${r.id}/overview`)}
                    className={`fade-up card-hover rounded-lg border border-line bg-surface p-5 ${
                      r.status === "done" ? "cursor-pointer" : ""
                    }`}
                    style={{ animationDelay: `${200 + i * 70}ms` }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="font-mono text-[13px] font-medium">{r.name}</div>
                      <span
                        className={`rounded border border-line px-2 py-0.5 text-xs ${
                          r.status === "done"
                            ? "text-ok"
                            : r.status === "failed"
                            ? "text-danger"
                            : "text-accent"
                        }`}
                      >
                        {r.status === "done"
                          ? "Ready"
                          : r.status === "failed"
                          ? "Failed"
                          : "Processing"}
                      </span>
                    </div>
                    <div className="mt-4 flex gap-6 text-[13px] text-muted">
                      <span>
                        <span className="font-mono tabular-nums text-ink">{r.files}</span> files
                      </span>
                      <span>
                        <span className="font-mono tabular-nums text-ink">{r.chunks}</span> chunks
                      </span>
                    </div>
                    {r.status === "done" && (
                      <span className="mt-4 inline-block text-[13px] font-medium text-accent">
                        Open
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}