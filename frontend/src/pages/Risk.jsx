import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { getRisk, rerunRisk } from "../api";

const COLUMNS = [
  ["Risk score", "score"],
  ["Commits (90 days)", "commits_90d"],
  ["Past bug fixes", "past_bugfixes"],
  ["Authors", "authors"],
  ["Max complexity", "max_ccn"],
  ["Code lines", "nloc"],
];

export default function Risk() {
  const { repoId } = useParams();
  const [state, setState] = useState({ status: "running", files: null, error: "" });
  const [fetchError, setFetchError] = useState("");

  async function load() {
    try {
      setState(await getRisk(repoId));
      setFetchError("");
    } catch (err) {
      setFetchError(err.message);
    }
  }

  useEffect(() => {
    setState({ status: "running", files: null, error: "" });
    load();
  }, [repoId]);

  // Check again every 3 seconds while the job runs
  useEffect(() => {
    if (state.status !== "running") return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [state.status, repoId]);

  async function recalc() {
    try {
      await rerunRisk(repoId);
      setState({ status: "running", files: null, error: "" });
    } catch (err) {
      setFetchError(err.message);
    }
  }

  const files = state.files;

  return (
    <>
      <PageHeader title="Bug risk">
        {state.status !== "running" && (
          <button
            onClick={recalc}
            className="rounded-md border border-line-strong px-3 py-1 text-[13px] text-muted transition-colors hover:text-ink"
          >
            Recalculate
          </button>
        )}
      </PageHeader>
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-5xl space-y-4 px-6 py-6">
          {fetchError && <p className="text-[13px] text-danger">{fetchError}</p>}
          {state.status === "running" && !fetchError && (
            <div className="rounded-lg border border-line bg-surface p-6">
              <p className="text-sm font-semibold">Calculating risk in the background</p>
              <p className="mt-1 text-[13px] text-muted">
                Reading commit history. You can leave this page and come back; the result is saved.
              </p>
              <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/10">
                <div className="h-1 w-1/3 animate-pulse rounded-full bg-accent" />
              </div>
            </div>
          )}
          {state.status === "failed" && (
            <p className="text-[13px] text-danger">Risk calculation failed: {state.error}</p>
          )}
          {files && files.length === 0 && (
            <p className="text-[13px] text-muted">No Python or Java files with history found.</p>
          )}
          {files && files.length > 0 && (
            <>
              <section className="overflow-x-auto rounded-lg border border-line bg-surface">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-line text-xs text-muted">
                      <th className="px-4 py-2 font-medium">File</th>
                      <th className="px-4 py-2 font-medium">Level</th>
                      {COLUMNS.map(([label]) => (
                        <th key={label} className="px-4 py-2 text-right font-medium">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {files.slice(0, 50).map((f) => (
                      <tr key={f.path} className="border-b border-line last:border-0 hover:bg-white/5">
                        <td className="px-4 py-2 font-mono text-[12px]" title={f.path}>
                          {f.path.split("/").slice(-2).join("/")}
                        </td>
                        <td className={`px-4 py-2 ${f.level === "High" ? "text-danger" : "text-muted"}`}>
                          {f.level}
                        </td>
                        {COLUMNS.map(([label, key]) => (
                          <td key={label} className="px-4 py-2 text-right tabular-nums">
                            {key === "score" ? f[key].toFixed(1) : f[key]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              <p className="text-[12px] text-muted">
                Files are ranked by the model&apos;s estimate of needing a bug fix in the next 180
                days. The score is for ranking, not an exact probability.
              </p>
            </>
          )}
        </div>
      </div>
    </>
  );
}