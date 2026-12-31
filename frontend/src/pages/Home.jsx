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
    const tick = (now) => {
      const p = Math.min((now - start) / 900, 1);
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

  const hour = new Date().getHours();
  const greeting = hour >= 5 && hour < 12 ? "Good morning" : hour >= 12 && hour < 17 ? "Good afternoon" : "Good evening";
  const card = "rounded-2xl border border-line bg-surface";

  return (
    <>
      <PageHeader title="Home" />
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-6xl space-y-5 px-6 py-6">
          <section className={`fade-up ${card} p-8 text-center`}>
            <p className="text-[13px] text-accent">{greeting}</p>
            <h2 className="mt-1 text-3xl font-semibold tracking-tight">Understand any codebase in minutes.</h2>
            <form onSubmit={handleSubmit} className="mx-auto mt-6 flex max-w-2xl gap-2">
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://github.com/owner/repository"
                spellCheck={false}
                className="h-12 flex-1 rounded-full border border-line-strong bg-[#0e1a24] px-5 font-mono text-[13px] outline-none placeholder:text-faint focus:border-accent"
              />
              <button
                type="submit"
                disabled={submitting}
                className="h-12 rounded-full bg-accent px-7 text-[13px] font-semibold hover:bg-accent-hover disabled:opacity-60"
              >
                {submitting ? "Starting..." : "Analyze"}
              </button>
            </form>
            {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
          </section>

          <div className="grid gap-5 lg:grid-cols-3">
            <section className={`${card} p-5 lg:col-span-2`}>
              <h3 className="mb-2 text-sm font-semibold">Recent repositories</h3>
              {!loaded ? (
                <p className="text-[13px] text-muted">Loading...</p>
              ) : repos.length === 0 ? (
                <p className="py-6 text-[13px] text-muted">No repositories yet. Paste a GitHub URL above to begin.</p>
              ) : (
                repos.slice(0, 6).map((r) => (
                  <button
                    key={r.id}
                    disabled={r.status !== "done"}
                    onClick={() => navigate(`/repos/${r.id}/overview`)}
                    className="flex w-full items-center gap-4 border-b border-line py-3 text-left last:border-0 enabled:hover:text-accent"
                  >
                    <span className="flex-1 truncate font-mono text-[14px]">{r.name}</span>
                    <span className="text-[12px] text-muted">{r.files} files, {r.chunks} chunks</span>
                    <span
                      className={`w-20 text-right text-[12px] ${
                        r.status === "done" ? "text-ok" : r.status === "failed" ? "text-danger" : "text-accent"
                      }`}
                    >
                      {r.status === "done" ? "Ready" : r.status === "failed" ? "Failed" : "Processing"}
                    </span>
                  </button>
                ))
              )}
            </section>

            <section className="grid grid-cols-2 content-start gap-3">
              {stats.map((s) => (
                <div key={s.label} className={`${card} p-4`}>
                  <div className="font-mono text-2xl font-semibold tabular-nums">
                    <CountUp value={s.value} />
                  </div>
                  <div className="mt-1 text-xs text-muted">{s.label}</div>
                </div>
              ))}
              <button
                onClick={() => navigate("/compare")}
                className={`${card} col-span-2 p-4 text-left text-[13px] hover:text-accent`}
              >
                Compare two repositories
              </button>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}