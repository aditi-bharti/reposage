import { useEffect, useState } from "react";
import { getOverview, listRepos } from "../api";

const METRICS = [
  ["Files", (d) => d.files],
  ["Lines", (d) => d.lines],
  ["Lines per file", (d) => (d.files ? Math.round(d.lines / d.files) : 0)],
  ["Test files", (d) => d.test_files],
  ["Test file share", (d) => `${d.files ? Math.round((100 * d.test_files) / d.files) : 0}%`],
  ["Dependency links", (d) => d.edges],
  ["Links per file", (d) => (d.files ? (d.edges / d.files).toFixed(2) : 0)],
  ["Languages", (d) => d.languages.map((l) => l.language).join(", ")],
  ["Largest file (lines)", (d) => d.largest_files[0]?.lines ?? 0],
];

function useOverview(id, onError) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let active = true;
    setData(null);
    if (id) {
      getOverview(id)
        .then((d) => active && setData(d))
        .catch((e) => active && onError(e.message));
    }
    return () => {
      active = false;
    };
  }, [id, onError]);
  return data;
}

export default function Compare() {
  const [repos, setRepos] = useState([]);
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [error, setError] = useState("");
  const a = useOverview(first, setError);
  const b = useOverview(second, setError);

  useEffect(() => {
    listRepos()
      .then(setRepos)
      .catch((e) => setError(e.message));
  }, []);

  const picker = (value, set, label) => (
    <label className="block rounded-lg border border-line bg-surface p-4 text-[12px] text-muted">
      {label}
      <select
        value={value}
        onChange={(e) => {
          setError("");
          set(e.target.value);
        }}
        className="mt-2 w-full rounded-md border border-line-strong bg-[#0e1a24] px-3 py-2 font-mono text-[15px] text-ink"
      >
        <option value="">Select repository</option>
        {repos.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="mx-auto flex min-h-full max-w-5xl flex-col justify-center gap-5">
        <h1 className="self-center rounded-lg bg-surface px-5 py-2 text-[24px] font-semibold text-ink">
          Compare repositories
        </h1>
        <div className="grid gap-4 md:grid-cols-2">
          {picker(first, setFirst, "First repository")}
          {picker(second, setSecond, "Second repository")}
        </div>
        {error && <p className="rounded-lg bg-surface p-4 text-[13px] text-danger">{error}</p>}
        {a && b ? (
          <div className="overflow-x-auto rounded-lg border border-line bg-surface px-6 py-2">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-line-strong text-[13px] text-muted">
                  <th className="py-3">Metric</th>
                  <th className="py-3 font-mono">{a.name}</th>
                  <th className="py-3 font-mono">{b.name}</th>
                </tr>
              </thead>
              <tbody>
                {METRICS.map(([label, get]) => (
                  <tr key={label} className="border-b border-line last:border-0">
                    <td className="py-3 text-[14px] text-muted">{label}</td>
                    <td className="py-3 font-mono text-[17px] text-ink">{get(a)}</td>
                    <td className="py-3 font-mono text-[17px] text-ink">{get(b)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="rounded-lg border border-line bg-surface p-10 text-center text-muted">
            Choose two repositories to see them side by side.
          </p>
        )}
      </div>
    </div>
  );
}