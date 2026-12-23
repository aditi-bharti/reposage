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

  const picker = (value, set) => (
    <select
      value={value}
      onChange={(e) => {
        setError("");
        set(e.target.value);
      }}
      className="rounded-md border border-line bg-surface px-2.5 py-1.5 text-[13px] text-ink"
    >
      <option value="">Select repository</option>
      {repos.map((r) => (
        <option key={r.id} value={r.id}>
          {r.name}
        </option>
      ))}
    </select>
  );

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <h1 className="text-[18px] font-semibold text-ink">Compare repositories</h1>
      <div className="mt-4 flex gap-3">
        {picker(first, setFirst)}
        {picker(second, setSecond)}
      </div>
      {error && <p className="mt-3 text-[13px] text-danger">{error}</p>}
      {a && b && (
        <table className="mt-4 w-full max-w-2xl text-left text-[13px]">
          <thead className="text-faint">
            <tr>
              <th className="py-2">Metric</th>
              <th>{a.name}</th>
              <th>{b.name}</th>
            </tr>
          </thead>
          <tbody>
            {METRICS.map(([label, get]) => (
              <tr key={label} className="border-t border-line">
                <td className="py-2 text-muted">{label}</td>
                <td className="font-mono text-ink">{get(a)}</td>
                <td className="font-mono text-ink">{get(b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}