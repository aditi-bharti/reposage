import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { API } from "../api";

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
  const [files, setFiles] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setFiles(null);
    setError("");
    fetch(`${API}/risk/${repoId}`)
      .then((r) => {
        if (!r.ok) throw new Error("Could not calculate risk.");
        return r.json();
      })
      .then((d) => setFiles(d.files))
      .catch((e) => setError(e.message));
  }, [repoId]);

  return (
    <>
      <PageHeader title="Bug risk" />
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-5xl space-y-4 px-6 py-6">
          {error && <p className="text-[13px] text-danger">{error}</p>}
          {!error && !files && (
            <p className="text-[13px] text-muted">Reading commit history. This can take a few minutes.</p>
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
                        <th key={label} className="px-4 py-2 text-right font-medium">{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {files.slice(0, 50).map((f) => (
                      <tr key={f.path} className="border-b border-line last:border-0 hover:bg-canvas">
                        <td className="px-4 py-2 font-mono text-[12px]" title={f.path}>
                          {f.path.split("/").slice(-2).join("/")}
                        </td>
                        <td className={`px-4 py-2 ${f.level === "High" ? "text-danger" : "text-muted"}`}>
                          {f.level}
                        </td>
                        {COLUMNS.map(([label, key]) => (
                          <td key={label} className="px-4 py-2 text-right tabular-nums">{key === "score" ? f[key].toFixed(1) : f[key]}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              <p className="text-[12px] text-muted">
                Files are ranked by the model&apos;s estimate of needing a bug fix in the next 180 days.
                The score is for ranking, not an exact probability.
              </p>
            </>
          )}
        </div>
      </div>
    </>
  );
}