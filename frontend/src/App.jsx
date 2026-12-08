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

export default function App() {
  const [api, setApi] = useState("checking");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [repos, setRepos] = useState([]);

  useEffect(() => {
    fetch(`${API}/health`)
      .then((r) => setApi(r.ok ? "online" : "offline"))
      .catch(() => setApi("offline"));
  }, []);

  function handleSubmit(e) {
    e.preventDefault();
    const value = url.trim().replace(/\/$/, "");
    if (!GITHUB_URL.test(value)) {
      setError("Enter a full repository URL, for example https://github.com/pallets/flask");
      return;
    }
    if (repos.some((r) => r.url === value)) {
      setError("This repository is already in the list.");
      return;
    }
    setError("");
    setRepos([{ url: value, status: "Queued", added: new Date() }, ...repos]);
    setUrl("");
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
                className="h-9 rounded-md bg-accent px-4 text-[13px] font-medium text-white transition-colors hover:bg-accent-hover"
              >
                Analyze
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
                    <th className="px-5 py-2 font-medium">Added</th>
                  </tr>
                </thead>
                <tbody>
                  {repos.map((r) => (
                    <tr key={r.url} className="border-b border-line last:border-0 hover:bg-canvas">
                      <td className="px-5 py-2.5 font-mono text-[12.5px]">
                        {r.url.replace("https://github.com/", "")}
                      </td>
                      <td className="px-5 py-2.5">
                        <span className="rounded border border-line px-2 py-0.5 text-xs text-muted">
                          {r.status}
                        </span>
                      </td>
                      <td className="px-5 py-2.5 text-muted">
                        {r.added.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}