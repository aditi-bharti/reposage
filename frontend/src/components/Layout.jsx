import { useEffect, useState } from "react";
import { NavLink, Outlet, useMatch } from "react-router-dom";
import {
  Activity,
  Database,
  FileText,
  GitPullRequest,
  MessageSquare,
  Network,
  ShieldAlert,
} from "lucide-react";
import { API, getRepo } from "../api";

const repoNav = [
  { label: "Chat", icon: MessageSquare, path: "chat" },
  { label: "Dependency graph", icon: Network, path: "graph" },
  { label: "Risk", icon: ShieldAlert, path: "risk" },  { label: "Quality", icon: Activity, path: "quality" },
  { label: "Documentation", icon: FileText, path: "documentation" },
  { label: "Pull requests", icon: GitPullRequest, path: "pulls" },
];

const API_STATES = {
  checking: { dot: "bg-faint", text: "Checking API" },
  online: { dot: "bg-ok", text: "API connected" },
  offline: { dot: "bg-danger", text: "API unreachable" },
};

const item = "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px]";
const linkClass = ({ isActive }) =>
  `${item} ${isActive ? "bg-canvas font-medium text-ink" : "text-muted hover:bg-canvas hover:text-ink"}`;

export default function Layout() {
  const [api, setApi] = useState("checking");
  const [repoName, setRepoName] = useState("");
  const match = useMatch("/repos/:repoId/*");
  const repoId = match?.params.repoId;

  useEffect(() => {
    fetch(`${API}/health`)
      .then((r) => setApi(r.ok ? "online" : "offline"))
      .catch(() => setApi("offline"));
  }, []);

  useEffect(() => {
    if (!repoId) {
      setRepoName("");
      return;
    }
    getRepo(repoId)
      .then((r) => setRepoName(r.name))
      .catch(() => setRepoName(""));
  }, [repoId]);

  const state = API_STATES[api];

  return (
    <div className="flex h-full">
      <aside className="flex w-56 shrink-0 flex-col border-r border-line bg-surface">
        <div className="flex h-12 items-center border-b border-line px-4 text-[15px] font-semibold tracking-tight">
          RepoSage
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
          <NavLink to="/" end className={linkClass}>
            <Database size={16} strokeWidth={1.75} />
            Repositories
          </NavLink>

          {repoId && (
            <>
              <div className="px-2.5 pb-1 pt-4">
                <div className="text-[11px] font-medium uppercase tracking-wide text-faint">
                  Repository
                </div>
                <div className="mt-0.5 truncate font-mono text-[12px] text-ink">
                  {repoName || "..."}
                </div>
              </div>
              {repoNav.map(({ label, icon: Icon, path }) =>
                path ? (
                  <NavLink key={label} to={`/repos/${repoId}/${path}`} className={linkClass}>
                    <Icon size={16} strokeWidth={1.75} />
                    {label}
                  </NavLink>
                ) : (
                  <div
                    key={label}
                    title="Not built yet"
                    className={`${item} cursor-not-allowed text-faint`}
                  >
                    <Icon size={16} strokeWidth={1.75} />
                    {label}
                  </div>
                )
              )}
            </>
          )}
        </nav>
        <div className="flex items-center gap-2 border-t border-line px-4 py-3 text-xs text-muted">
          <span className={`h-2 w-2 rounded-full ${state.dot}`} />
          {state.text}
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Outlet />
      </main>
    </div>
  );
}