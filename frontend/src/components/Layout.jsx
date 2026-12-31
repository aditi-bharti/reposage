import { useEffect, useState } from "react";
import { NavLink, Outlet, useMatch } from "react-router-dom";
import {
  Activity,
  BookOpen,
  Braces,
  Database,
  FileText,
  GitPullRequest,
  Home,
  LayoutDashboard,
  ListOrdered,
  MessageSquare,
  Network,
  Search,
  ShieldAlert,
  KeyRound,
  Columns2,
} from "lucide-react";
import { API, getRepo } from "../api";

const repoNav = [
  { label: "Overview", icon: LayoutDashboard, path: "overview" },
  { label: "Chat", icon: MessageSquare, path: "chat" },
  { label: "Search", icon: Search, path: "search" },
  { label: "Dependency graph", icon: Network, path: "graph" },
  { label: "Risk", icon: ShieldAlert, path: "risk" },
  { label: "Fix first", icon: ListOrdered, path: "fix-first" },
  { label: "Function risk", icon: Braces, path: "functions" },
  { label: "Quality", icon: Activity, path: "quality" },
  { label: "Documentation", icon: FileText, path: "docs" },
  { label: "Onboarding guide", icon: BookOpen, path: "onboarding" },
  { label: "Pull requests", icon: GitPullRequest, path: "pulls" },
  { label: "Secrets", icon: KeyRound, path: "secrets" },
];

const API_STATES = {
  checking: { dot: "bg-faint", text: "Checking API" },
  online: { dot: "bg-ok", text: "API connected" },
  offline: { dot: "bg-danger", text: "API unreachable" },
};

const item = "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[15px] transition-colors";
const linkClass = ({ isActive }) =>
  `${item} ${
    isActive ? "bg-white/10 font-medium text-ink" : "text-muted hover:bg-white/5 hover:text-ink"
  }`;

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
      <aside className="flex w-72 shrink-0 flex-col border-r border-line bg-surface">
        <div className="flex h-12 items-center border-b border-line px-4 text-[17px] font-semibold tracking-tight">
          RepoSage
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
          <NavLink to="/" end className={linkClass}>
            <Home size={20} strokeWidth={1.75} />
            Home
          </NavLink>
          <NavLink to="/repositories" className={linkClass}>
            <Database size={20} strokeWidth={1.75} />
            Repositories
          </NavLink>
          <NavLink to="/compare" className={linkClass}>
             <Columns2 size={20} strokeWidth={1.75} />
            Compare
          </NavLink>

          {repoId && (
            <>
              <div className="px-2.5 pb-1 pt-4">
                <div className="text-[13px] font-medium uppercase tracking-wide text-faint">
                  Repository
                </div>
                <div className="mt-0.5 truncate font-mono text-[14px] text-ink">
                  {repoName || "..."}
                </div>
              </div>
              {repoNav.map(({ label, icon: Icon, path }) => (
                <NavLink key={label} to={`/repos/${repoId}/${path}`} className={linkClass}>
                  <Icon size={20} strokeWidth={1.75} />
                  {label}
                </NavLink>
              ))}
            </>
          )}
        </nav>
        <div className="flex items-center gap-2 border-t border-line px-4 py-3 text-[14px] text-muted">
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