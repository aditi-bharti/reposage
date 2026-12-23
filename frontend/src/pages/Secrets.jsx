import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getSecrets } from "../api";

export default function Secrets() {
  const { repoId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    getSecrets(repoId)
      .then((d) => active && setData(d))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [repoId]);

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <h1 className="text-[18px] font-semibold text-ink">Secrets scan</h1>
      {error && <p className="mt-3 text-[13px] text-danger">{error}</p>}
      {!data && !error && <p className="mt-3 text-[13px] text-muted">Scanning...</p>}
      {data && (
        <>
          <p className="mt-1 text-[13px] text-muted">
            {data.total} findings in {data.scanned} files (latest commit only)
          </p>
          {data.total > 0 && (
            <table className="mt-4 w-full text-left text-[13px]">
              <thead className="text-faint">
                <tr>
                  <th className="py-2">Severity</th>
                  <th>Type</th>
                  <th>Location</th>
                  <th>Preview</th>
                </tr>
              </thead>
              <tbody>
                {data.findings.map((f) => (
                  <tr key={`${f.path}:${f.line}`} className="border-t border-line">
                    <td className={`py-2 ${f.severity === "high" ? "text-danger" : "text-muted"}`}>
                      {f.severity}
                    </td>
                    <td className="text-ink">{f.rule}</td>
                    <td className="break-all font-mono text-muted">
                      {f.path}:{f.line}
                      {f.in_test && " (test)"}
                    </td>
                    <td className="font-mono text-muted">{f.preview}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </div>
  );
}