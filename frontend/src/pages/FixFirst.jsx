import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { getFixFirst } from "../api";

export default function FixFirst() {
  const { repoId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [onlyUntested, setOnlyUntested] = useState(false);

  useEffect(() => {
    setData(null);
    setError("");
    getFixFirst(repoId)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [repoId]);

  const all = data?.files;
  const files = all && (onlyUntested ? all.filter((f) => f.tests === 0) : all).slice(0, 50);
  const untestedHigh = all ? all.filter((f) => f.tests === 0 && f.level === "High").length : 0;

  return (
    <>
      <PageHeader title="Fix first">
        {all && (
          <label className="flex cursor-pointer items-center gap-2 text-[15px] text-muted">
            <input
              type="checkbox"
              checked={onlyUntested}
              onChange={(e) => setOnlyUntested(e.target.checked)}
              className="accent-[#5eead4]"
            />
            Untested only
          </label>
        )}
      </PageHeader>
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-6xl space-y-4 px-6 py-6">
          {error && <p className="text-[15px] text-danger">{error}</p>}
          {!error && !data && <p className="text-[15px] text-muted">Loading...</p>}
          {data && !all && (
            <div className="rounded-lg border border-line bg-surface p-6 text-[15px] text-muted">
              Risk results are not ready.{" "}
              <Link to={`/repos/${repoId}/risk`} className="text-accent hover:underline">
                Open the Risk page
              </Link>{" "}
              to run the calculation, then come back.
            </div>
          )}
          {all && all.length === 0 && (
            <p className="text-[15px] text-muted">No files with history found.</p>
          )}
          {all && all.length > 0 && (
            <>
              <div className="rounded-lg border border-line bg-surface px-5 py-4 text-[15px]">
                <span className="font-mono text-2xl font-semibold tabular-nums text-danger">
                  {untestedHigh}
                </span>{" "}
                <span className="text-muted">high-risk files have no test that imports them.</span>
              </div>
              <section className="overflow-x-auto rounded-lg border border-line bg-surface">
                <table className="w-full text-left text-[15px]">
                  <thead>
                    <tr className="border-b border-line text-[14px] text-muted">
                      <th className="px-4 py-2 font-medium">#</th>
                      <th className="px-4 py-2 font-medium">File</th>
                      <th className="px-4 py-2 font-medium">Priority</th>
                      <th className="px-4 py-2 text-right font-medium">Risk score</th>
                      <th className="px-4 py-2 text-right font-medium">Files affected</th>
                      <th className="px-4 py-2 text-right font-medium">Tests</th>
                      <th className="px-4 py-2 font-medium">Level</th>
                    </tr>
                  </thead>
                  <tbody>
                    {files.map((f, i) => (
                      <tr key={f.path} className="border-b border-line last:border-0 hover:bg-white/5">
                        <td className="px-4 py-2 font-mono text-muted tabular-nums">{i + 1}</td>
                        <td className="px-4 py-2 font-mono text-[14px]" title={f.path}>
                          {f.path.split("/").slice(-2).join("/")}
                        </td>
                        <td className="w-40 px-4 py-2">
                          <div className="flex items-center gap-2">
                            <div className="h-1 flex-1 rounded-full bg-white/10">
                              <div
                                className="bar-grow h-1 rounded-full bg-accent"
                                style={{ width: `${f.priority}%` }}
                              />
                            </div>
                            <span className="w-10 text-right font-mono text-[14px] tabular-nums">
                              {f.priority.toFixed(0)}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">{f.score.toFixed(1)}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{f.dependents}</td>
                        <td
                          className={`px-4 py-2 text-right tabular-nums ${
                            f.tests === 0 ? "text-danger" : "text-muted"
                          }`}
                        >
                          {f.tests === 0 ? "None" : f.tests}
                        </td>
                        <td className={`px-4 py-2 ${f.level === "High" ? "text-danger" : "text-muted"}`}>
                          {f.level}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              <p className="text-[14px] text-muted">
                Priority is the risk score multiplied by the number of files that depend on the file
                (directly or indirectly), scaled so the top file is 100. Tests counts test files
                that import the file directly.
              </p>
            </>
          )}
        </div>
      </div>
    </>
  );
}