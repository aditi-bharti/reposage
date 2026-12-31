import { useState } from "react";
import { useParams } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { API } from "../api";

const VERDICT = { pass: "Pass", warn: "Warning", fail: "Fail" };

export default function Pulls() {
  const { repoId } = useParams();
  const [url, setUrl] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function analyze() {
    setBusy(true);
    setError("");
    setData(null);
    try {
      const r = await fetch(`${API}/pulls/${repoId}?url=${encodeURIComponent(url)}`);
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.detail || "Analysis failed.");
      setData(body);
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  return (
    <>
      <PageHeader title="Pull requests" />
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-6xl space-y-4 px-6 py-6">
          <div className="flex gap-2">
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://github.com/owner/repo/pull/123"
              className="flex-1 rounded-md border border-line bg-surface px-3 py-2 text-[15px]"
            />
            <button
              onClick={analyze}
              disabled={busy || !url}
              className="rounded-md bg-accent px-4 py-2 text-[15px] font-medium text-white disabled:opacity-50"
            >
              {busy ? "Analyzing..." : "Analyze"}
            </button>
          </div>
          {error && <p className="text-[15px] text-danger">{error}</p>}
          {data && (
            <>
              <section
                className={`rounded-lg border bg-surface px-5 py-4 text-[15px] ${
                  data.gate.verdict === "fail" ? "border-danger" : "border-line"
                }`}
              >
                <div className="mb-1 font-semibold">Risk gate: {VERDICT[data.gate.verdict]}</div>
                <p className="text-muted">
                  Highest file score {data.gate.top_score}%. Fails at {data.gate.fail_at}%, warns at{" "}
                  {data.gate.warn_at}%.
                </p>
                {data.gate.flagged.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {data.gate.flagged.map((f) => (
                      <li key={f.path}>
                        <span className="font-mono text-[14px]">{f.path}</span>{" "}
                        <span className="tabular-nums">{f.score}%</span>
                        {f.reasons.length > 0 && (
                          <span className="text-muted"> ({f.reasons.map((r) => r.feature).join(", ")})</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section className="overflow-x-auto rounded-lg border border-line bg-surface">
                <table className="w-full text-left text-[15px]">
                  <thead>
                    <tr className="border-b border-line text-[14px] text-muted">
                      {["File", "Status", "Added", "Deleted", "Risk", "Score", "Files affected"].map((h) => (
                        <th key={h} className="px-4 py-2 font-medium">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.files.map((f) => (
                      <tr key={f.path} className="border-b border-line last:border-0">
                        <td className="px-4 py-2 font-mono text-[14px]">{f.path}</td>
                        <td className="px-4 py-2 text-muted">{f.status}</td>
                        <td className="px-4 py-2 tabular-nums">{f.additions}</td>
                        <td className="px-4 py-2 tabular-nums">{f.deletions}</td>
                        <td className={`px-4 py-2 ${f.risk === "High" ? "text-danger" : ""}`}>{f.risk}</td>
                        <td className="px-4 py-2 tabular-nums">{f.score ?? "-"}</td>
                        <td className="px-4 py-2 tabular-nums">{f.affected}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              <section className="rounded-lg border border-line bg-surface px-5 py-4 text-[15px]">
                <div className="mb-2 font-semibold">Review</div>
                <p className="whitespace-pre-wrap">{data.review}</p>
              </section>
              <section className="rounded-lg border border-line bg-surface px-5 py-4 text-[15px]">
                <div className="mb-2 font-semibold">Other files affected ({data.affected.length})</div>
                <ul className="font-mono text-[14px] text-muted">
                  {data.affected.map((p) => <li key={p}>{p}</li>)}
                </ul>
              </section>
            </>
          )}
        </div>
      </div>
    </>
  );
}