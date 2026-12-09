import { useEffect, useState } from "react";
import {
  Activity,
  Database,
  FileText,
  GitPullRequest,
  MessageSquare,
  Network,
  ShieldAlert,
} from "lucide-react";

const API = "http://localhost:8000";
const GITHUB_URL = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/;
const IN_PROGRESS = ["queued", "cloning", "scanning", "parsing"];

const nav = [
  { label: "Repositories", icon: Database, enabled: true },
  { label: "Chat", icon: MessageSquare },
  { label: "Dependency graph", icon: Network },
  { label: "Risk", icon: ShieldAlert },
  { label: "Quality", icon: Activity },
  { label: "Documentation", icon: FileText },
  { label: "Pull requests", icon: GitPullRequest },
];

const API_STATES = {
  checking: { dot: "bg-faint", text: "Checking API" },
  online: { dot: "bg-ok", text: "API connected" },
  offline: { dot: "bg-danger", text: "API unreachable" },
};

const STATUS = {
  queued: { label: "Queued", style: "text-muted" },
  cloning: { label: "Downloading", style: "text-accent" },
  scanning: { label: "Scanning files", style: "text-accent" },
  parsing: { label: "Parsing code", style: "text-accent" },
  done: { label: "Ready", style: "text-ok" },
  failed: { label: "Failed", style: "text-danger" },
};

export default function App() {
  const [api, setApi] = useState("checking");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [repos, setRepos] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  async function loadRepos() {
    try {
      const res = await fetch(`${API}/repos`);
      if (!res.ok) throw new Error("bad response");
      setRepos(await res.json());
      setApi("online");
    } catch {
      setApi("offline");
    }
  }

  // Load the list when the page opens
  useEffect(() => {
    loadRepos();
  }, []);

  // While any repository is still being processed, check again every 2 seconds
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
      const res = await fetch(`${API}/repos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: value }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || "The server rejected this request.");
      }
      setUrl("");
      await loadRepos();
    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Cannot reach the API. Is the backend running?"
          : err.message
      );
    } finally {
      setSubmitting(false);
    }
  }

  const state = API_STATES[api];

  return (
    <div className="flex h-full">
      <aside className="flex w-56 shrink-0 flex-col border-r border-line bg-surface">
        <div className="flex h-12 items-center border-b border-line px-4 text-[15px] font-semibold tracking-tight">
          RepoSage
        </div>
        <nav className="flex-1 space-y-0.5 p-2">
          {nav.map(({ label, icon: Icon, enabled }) => (
            <div
              key={label}
              title={enabled ? undefined : "Not built yet"}
              className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] ${
                enabled ? "bg-canvas font-medium text-ink" : "cursor-not-allowed text-faint"
              }`}
            >
              <Icon size={16} strokeWidth={1.75} />
              {label}
            </div>
          ))}
        </nav>
        <div className="flex items-center gap-2 border-t border-line px-4 py-3 text-xs text-muted">
          <span className={`h-2 w-2 rounded-full ${state.dot}`} />
          {state.text}
        </div>
      </aside>

      <main className="flex-1 overflow-auto">
        <header className="flex h-12 items-center border-b border-line bg-surface px-6">
          <h1 className="text-sm font-semibold">Repositories</h1>
        </header>

        <div className="mx-auto max-w-4xl space-y-6 px-6 py-6">
          <section className="rounded-lg border border-line bg-surface p-5">
            <h2 className="text-sm font-semibold">Analyze a repository</h2>
            <p className="mt-1 text-[13px] text-muted">
              Public GitHub repositories written in Python or Java are supported.
            </p>
            <form onSubmit={handleSubmit} className="mt-4 flex gap-2">
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://github.com/owner/repository"
                spellCheck={false}
                className="h-9 flex-1 rounded-md border border-line-strong bg-surface px-3 font-mono text-[13px] outline-none placeholder:text-faint focus:border-accent focus:ring-1 focus:ring-accent"
              />
              <button
                type="submit"
                disabled={submitting}
                className="h-9 rounded-md bg-accent px-4 text-[13px] font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Starting..." : "Analyze"}
              </button>
            </form>
            {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
          </section>

          <section className="rounded-lg border border-line bg-surface">
            <div className="border-b border-line px-5 py-3 text-sm font-semibold">
              Analyzed repositories
            </div>
            {repos.length === 0 ? (
              <p className="px-5 py-10 text-center text-[13px] text-muted">
                No repositories yet. Enter a GitHub URL above to begin.
              </p>
            ) : (
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line text-xs text-muted">
                    <th className="px-5 py-2 font-medium">Repository</th>
                    <th className="px-5 py-2 font-medium">Status</th>
                    <th className="px-5 py-2 text-right font-medium">Files</th>
                    <th className="px-5 py-2 text-right font-medium">Chunks</th>
                    <th className="px-5 py-2 font-medium">Added</th>
                  </tr>
                </thead>
                <tbody>
                  {repos.map((r) => {
                    const s = STATUS[r.status] || STATUS.queued;
                    return (
                      <tr key={r.id} className="border-b border-line last:border-0 hover:bg-canvas">
                        <td className="px-5 py-2.5 font-mono text-[12.5px]">{r.name}</td>
                        <td className="px-5 py-2.5">
                          <span
                            title={r.error || undefined}
                            className={`rounded border border-line px-2 py-0.5 text-xs ${s.style}`}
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
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}