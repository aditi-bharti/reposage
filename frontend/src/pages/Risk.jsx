import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { analyzeRepo, getRepo, getRisk, rerunRisk } from "../api";
import { downloadPdf } from "../pdf";

const COLUMNS = [
  ["Risk score", "score"],
  ["Commits (90 days)", "commits_90d"],
  ["Past bug fixes", "past_bugfixes"],
  ["Authors", "authors"],
  ["Max complexity", "max_ccn"],
  ["Code lines", "nloc"],
];

const FEATURE_LABELS = {
  n_commits: "Total commits",
  churn: "Lines changed",
  added: "Lines added",
  deleted: "Lines deleted",
  authors: "Authors",
  age_days: "File age (days)",
  days_since_last: "Days since last change",
  commits_90d: "Commits in 90 days",
  past_bugfixes: "Past bug fixes",
  bugfix_ratio: "Bug-fix ratio",
  recent_bugfixes: "Recent bug fixes",
  avg_change_size: "Average change size",
  nloc: "Code lines",
  functions: "Functions",
  max_ccn: "Max complexity",
  avg_ccn: "Average complexity",
};

const BUTTON =
  "rounded-md border border-line-strong px-3 py-1 text-[15px] text-muted transition-colors hover:text-ink disabled:opacity-50";

function Change({ value }) {
  if (value === null) return "New";
  if (value === undefined) return "-";
  const color = value > 0 ? "text-danger" : value < 0 ? "text-ok" : "text-muted";
  return <span className={color}>{`${value > 0 ? "+" : ""}${value.toFixed(1)}`}</span>;
}

export default function Risk() {
  const { repoId } = useParams();
  const [state, setState] = useState({ status: "running", files: null, error: "" });
  const [fetchError, setFetchError] = useState("");
  const [busy, setBusy] = useState(false);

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
    if (state.status !== "running" || busy) return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [state.status, repoId, busy]);

  async function recalc() {
    try {
      await rerunRisk(repoId);
      setState({ status: "running", files: null, error: "" });
    } catch (err) {
      setFetchError(err.message);
    }
  }

  async function reanalyze() {
    setBusy(true);
    setFetchError("");
    try {
      let repo = await analyzeRepo((await getRepo(repoId)).url);
      while (!["done", "failed"].includes(repo.status)) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        repo = await getRepo(repoId);
      }
      if (repo.status === "failed") throw new Error(repo.error);
      setState({ status: "running", files: null, error: "" });
    } catch (err) {
      setFetchError(err.message);
    } finally {
      setBusy(false);
    }
  }
    function report() {
    const rows = state.files.slice(0, 10).map((f) => {
      const why = (f.reasons || [])
        .map((r) => `${r.impact > 0 ? "+" : "-"} ${FEATURE_LABELS[r.feature] || r.feature} ${r.value}`)
        .join(", ");
      return `| \`${f.path}\` | ${f.score.toFixed(1)}% | ${f.level} | ${why} |`;
    });
    downloadPdf(
      [
        "# RepoSage risk report",
        `Date: ${new Date().toLocaleDateString()}`,
        "## Top risky files",
        "| File | Risk | Level | Why (+ raises, - lowers) |\n|---|---|---|---|\n" + rows.join("\n"),
        "Scores are estimates to help decide what to review first. They do not prove a file has a bug.",
      ].join("\n\n"),
      "RepoSage Risk Report"
    );
  }

  const files = state.files;

  return (
    <>
      <PageHeader title="Bug risk">
        <div className="flex gap-2">
          {state.files?.length > 0 && (
            <button onClick={report} className={BUTTON}>Download PDF</button>
          )}
          <button onClick={reanalyze} disabled={busy || state.status === "running"} className={BUTTON}>
            {busy ? "Re-analyzing..." : "Re-analyze"}
          </button>
          {state.status !== "running" && (
            <button onClick={recalc} disabled={busy} className={BUTTON}>
              Recalculate
            </button>
          )}
        </div>
      </PageHeader>
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-6xl space-y-4 px-6 py-6">
          {fetchError && <p className="text-[15px] text-danger">{fetchError}</p>}
          {state.status === "running" && !fetchError && (
            <div className="rounded-lg border border-line bg-surface p-6">
              <p className="text-base font-semibold">Calculating risk in the background</p>
              <p className="mt-1 text-[15px] text-muted">
                Reading commit history. You can leave this page and come back; the result is saved.
              </p>
              <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/10">
                <div className="h-1 w-1/3 animate-pulse rounded-full bg-accent" />
              </div>
            </div>
          )}
          {state.status === "failed" && (
            <p className="text-[15px] text-danger">Risk calculation failed: {state.error}</p>
          )}
          {files && files.length === 0 && (
            <p className="text-[15px] text-muted">No Python or Java files with history found.</p>
          )}
          {files && files.length > 0 && (
            <>
              <section className="overflow-x-auto rounded-lg border border-line bg-surface">
                <table className="w-full text-left text-[15px]">
                  <thead>
                    <tr className="border-b border-line text-[14px] text-muted">
                      <th className="px-4 py-2 font-medium">File</th>
                      <th className="px-4 py-2 font-medium">Level</th>
                      <th className="px-4 py-2 text-right font-medium">Change</th>
                      {COLUMNS.map(([label]) => (
                        <th key={label} className="px-4 py-2 text-right font-medium">
                          {label}
                        </th>
                      ))}
                      <th className="px-4 py-2 font-medium">Why</th>
                    </tr>
                  </thead>
                  <tbody>
                    {files.slice(0, 50).map((f) => (
                      <tr key={f.path} className="border-b border-line last:border-0 hover:bg-white/5">
                        <td className="px-4 py-2 font-mono text-[14px]" title={f.path}>
                          {f.path.split("/").slice(-2).join("/")}
                        </td>
                        <td className={`px-4 py-2 ${f.level === "High" ? "text-danger" : "text-muted"}`}>
                          {f.level}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          <Change value={f.change} />
                        </td>
                        {COLUMNS.map(([label, key]) => (
                          <td key={label} className="px-4 py-2 text-right tabular-nums">
                            {key === "score" ? f[key].toFixed(1) : f[key]}
                          </td>
                        ))}
                        <td className="px-4 py-2">
                          <div className="flex flex-wrap gap-1.5">
                            {(f.reasons || []).map((r) => (
                              <span
                                key={r.feature}
                                title={`${r.impact > 0 ? "Raises" : "Lowers"} the score`}
                                className={`whitespace-nowrap rounded border border-line px-1.5 py-0.5 text-[11.5px] ${
                                  r.impact > 0 ? "text-danger" : "text-ok"
                                }`}
                              >
                                {r.impact > 0 ? "+" : "-"} {FEATURE_LABELS[r.feature] || r.feature}{" "}
                                <span className="font-mono">{r.value}</span>
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              <p className="text-[14px] text-muted">
                Files are ranked by the model&apos;s estimate of needing a bug fix in the next 180
                days. The score is a calibrated probability (percent chance of a bug fix in that
                period). Red tags raise a file&apos;s score and green tags lower it (SHAP). If the
                Why column is empty, click Recalculate.
              </p>
            </>
          )}
        </div>
      </div>
    </>
  );
}