import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { analyzeRepo, deleteRepo, listRepos } from "../api";

const GITHUB_URL = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/;
const IN_PROGRESS = ["queued", "cloning", "scanning", "parsing", "indexing"];

const STATUS = {
  queued: { label: "Queued", style: "text-muted" },
  cloning: { label: "Downloading", style: "text-accent" },
  scanning: { label: "Scanning files", style: "text-accent" },
  parsing: { label: "Parsing code", style: "text-accent" },
  indexing: { label: "Indexing", style: "text-accent" },
  done: { label: "Ready", style: "text-ok" },
  failed: { label: "Failed", style: "text-danger" },
};

export default function Repositories() {
  const navigate = useNavigate();
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [repos, setRepos] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [listError, setListError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmId, setConfirmId] = useState(null);

  async function loadRepos() {
    try {
      setRepos(await listRepos());
      setListError("");
    } catch (err) {
      setListError(err.message);
    } finally {
      setLoaded(true);
    }
  }

  useEffect(() => {
    loadRepos();
  }, []);

  useEffect(() => {
    if (!listError) return;
    const timer = setInterval(loadRepos, 3000);
    return () => clearInterval(timer);
  }, [listError]);

  const busy = repos.some((r) => IN_PROGRESS.includes(r.status));
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(loadRepos, 2000);
    return () => clearInterval(timer);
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
      await loadRepos();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id) {
    try {
      await deleteRepo(id);
      setConfirmId(null);
      await loadRepos();
    } catch (err) {
      setConfirmId(null);
      setError(err.message);
    }
  }

  return (
    <>
      <PageHeader title="Repositories" />
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-6xl space-y-6 px-6 py-6">
          <section className="rounded-lg border border-line bg-surface p-5">
            <h2 className="text-base font-semibold">Analyze a repository</h2>
            <p className="mt-1 text-[15px] text-muted">
              Public GitHub repositories written in Python or Java are supported.
            </p>
            <form onSubmit={handleSubmit} className="mt-4 flex gap-2">
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://github.com/owner/repository"
                spellCheck={false}
                className="h-9 flex-1 rounded-md border border-line-strong bg-surface px-3 font-mono text-[15px] outline-none placeholder:text-faint focus:border-accent focus:ring-1 focus:ring-accent"
              />
              <button
                type="submit"
                disabled={submitting}
                className="h-9 rounded-md bg-accent px-4 text-[15px] font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Starting..." : "Analyze"}
              </button>
            </form>
            {error && <p className="mt-2 text-[15px] text-danger">{error}</p>}
          </section>

          <section className="rounded-lg border border-line bg-surface">
            <div className="border-b border-line px-5 py-3 text-base font-semibold">
              Analyzed repositories
            </div>

            {!loaded ? (
              <p className="px-5 py-10 text-center text-[15px] text-muted">Loading...</p>
            ) : listError ? (
              <div className="px-5 py-10 text-center text-[15px]">
                <p className="text-danger">Could not load the list: {listError}</p>
                <p className="mt-1 text-muted">Trying again automatically.</p>
              </div>
            ) : repos.length === 0 ? (
              <p className="px-5 py-10 text-center text-[15px] text-muted">
                No repositories yet. Enter a GitHub URL above to begin.
              </p>
            ) : (
              <table className="w-full text-left text-[15px]">
                <thead>
                  <tr className="border-b border-line text-[14px] text-muted">
                    <th className="px-5 py-2 font-medium">Repository</th>
                    <th className="px-5 py-2 font-medium">Status</th>
                    <th className="px-5 py-2 text-right font-medium">Files</th>
                    <th className="px-5 py-2 text-right font-medium">Chunks</th>
                    <th className="px-5 py-2 font-medium">Added</th>
                    <th className="px-5 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {repos.map((r) => {
                    const s = STATUS[r.status] || STATUS.queued;
                    const ready = r.status === "done";
                    return (
                      <tr
                        key={r.id}
                        onClick={() => ready && navigate(`/repos/${r.id}/overview`)}
                        className={`border-b border-line last:border-0 hover:bg-canvas ${
                          ready ? "cursor-pointer" : ""
                        }`}
                      >
                        <td className="px-5 py-2.5 font-mono text-[14px]">{r.name}</td>
                        <td className="px-5 py-2.5">
                          <span
                            title={r.error || undefined}
                            className={`rounded border border-line px-2 py-0.5 text-[14px] ${s.style}`}
                          >
                            {s.label}
                          </span>
                        </td>
                        <td className="px-5 py-2.5 text-right tabular-nums text-muted">{r.files}</td>
                        <td className="px-5 py-2.5 text-right tabular-nums text-muted">{r.chunks}</td>
                        <td className="px-5 py-2.5 text-muted">
                          {new Date(r.created_at).toLocaleString([], {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </td>
                        <td
                          onClick={(e) => e.stopPropagation()}
                          className="whitespace-nowrap px-5 py-2.5 text-right"
                        >
                          {ready && (
                            <Link
                              to={`/repos/${r.id}/chat`}
                              className="mr-4 font-medium text-accent hover:underline"
                            >
                              Open chat
                            </Link>
                          )}
                          {confirmId === r.id ? (
                            <>
                              <button
                                onClick={() => handleDelete(r.id)}
                                className="mr-3 font-medium text-danger hover:underline"
                              >
                                Confirm delete
                              </button>
                              <button
                                onClick={() => setConfirmId(null)}
                                className="text-muted hover:underline"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            !IN_PROGRESS.includes(r.status) && (
                              <button
                                onClick={() => setConfirmId(r.id)}
                                className="text-muted hover:text-danger hover:underline"
                              >
                                Delete
                              </button>
                            )
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        </div>
      </div>
    </>
  );
}