import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { getFunctionRisk } from "../api";

export default function FunctionRisk() {
  const { repoId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    setError("");
    getFunctionRisk(repoId)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [repoId]);

  const funcs = data?.functions;
  const top = funcs?.[0]?.score || 1;

  return (
    <>
      <PageHeader title="Function risk" />
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-6xl space-y-4 px-6 py-6">
          {error && <p className="text-[15px] text-danger">{error}</p>}
          {!error && !data && <p className="text-[15px] text-muted">Loading...</p>}
          {data && !funcs && (
            <div className="rounded-lg border border-line bg-surface p-6 text-[15px] text-muted">
              Risk results are not ready.{" "}
              <Link to={`/repos/${repoId}/risk`} className="text-accent hover:underline">
                Open the Risk page
              </Link>{" "}
              to run the calculation, then come back.
            </div>
          )}
          {funcs && funcs.length === 0 && (
            <p className="text-[15px] text-muted">No functions found.</p>
          )}
          {funcs && funcs.length > 0 && (
            <>
              <section className="overflow-x-auto rounded-lg border border-line bg-surface">
                <table className="w-full text-left text-[15px]">
                  <thead>
                    <tr className="border-b border-line text-[14px] text-muted">
                      <th className="px-4 py-2 font-medium">#</th>
                      <th className="px-4 py-2 font-medium">Function</th>
                      <th className="px-4 py-2 font-medium">File</th>
                      <th className="px-4 py-2 font-medium">Score</th>
                      <th className="px-4 py-2 text-right font-medium">Complexity</th>
                      <th className="px-4 py-2 text-right font-medium">Lines</th>
                      <th className="px-4 py-2 text-right font-medium">Params</th>
                    </tr>
                  </thead>
                  <tbody>
                    {funcs.map((f, i) => (
                      <tr
                        key={`${f.file}:${f.start_line}`}
                        className="border-b border-line last:border-0 hover:bg-white/5"
                      >
                        <td className="px-4 py-2 font-mono text-muted tabular-nums">{i + 1}</td>
                        <td className="px-4 py-2 font-mono text-[14px]">{f.name}</td>
                        <td className="px-4 py-2 font-mono text-[14px] text-muted" title={f.file}>
                          {f.file.split("/").slice(-2).join("/")}:{f.start_line}
                        </td>
                        <td className="w-40 px-4 py-2">
                          <div className="flex items-center gap-2">
                            <div className="h-1 flex-1 rounded-full bg-white/10">
                              <div
                                className="bar-grow h-1 rounded-full bg-accent"
                                style={{ width: `${(f.score / top) * 100}%` }}
                              />
                            </div>
                            <span className="w-10 text-right font-mono text-[14px] tabular-nums">
                              {f.score.toFixed(1)}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">{f.ccn}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{f.nloc}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{f.params}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              <p className="text-[14px] text-muted">
                Score is the file&apos;s risk score multiplied by how complex and long the function
                is compared with the other functions in that file. Only the 25 riskiest files are
                scanned. This is a ranking aid, not a trained function-level model.
              </p>
            </>
          )}
        </div>
      </div>
    </>
  );
}