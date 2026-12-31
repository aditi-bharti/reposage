import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { getOverview } from "../api";
import RiskTrend from "../components/RiskTrend";

const LANG_COLORS = ["#5eead4", "#818cf8", "#38bdf8", "#c084fc", "#fbbf24"];

function CountUp({ value }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min((now - start) / 900, 1);
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{shown.toLocaleString()}</>;
}

function BarList({ rows, labelKey, valueKey, unit }) {
  const max = Math.max(...rows.map((r) => r[valueKey]), 1);
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r[labelKey]}>
          <div className="flex items-baseline justify-between gap-3 text-[14px]">
            <span className="truncate font-mono" title={r[labelKey]}>
              {r[labelKey]}
            </span>
            <span className="shrink-0 font-mono text-muted tabular-nums">
              {r[valueKey].toLocaleString()} {unit}
            </span>
          </div>
          <div className="mt-1.5 h-1 rounded-full bg-white/10">
            <div
              className="bar-grow h-1 rounded-full bg-accent"
              style={{ width: `${(r[valueKey] / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Overview() {
  const { repoId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    setError("");
    getOverview(repoId)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [repoId]);

  if (error) {
    return (
      <>
        <PageHeader title="Overview" />
        <p className="p-6 text-[15px] text-danger">{error}</p>
      </>
    );
  }
  if (!data) {
    return (
      <>
        <PageHeader title="Overview" />
        <p className="p-6 text-[15px] text-muted">Loading...</p>
      </>
    );
  }

  const totalLines = data.languages.reduce((n, l) => n + l.lines, 0) || 1;
  const testShare = data.files ? Math.round((data.test_files / data.files) * 100) : 0;

  const stats = [
    { label: "Files", value: data.files },
    { label: "Lines of code", value: data.lines },
    { label: "Code chunks", value: data.chunks },
    { label: "Dependencies", value: data.edges },
  ];

  const links = [
    { label: "Ask a question", to: "chat" },
    { label: "Dependency graph", to: "graph" },
    { label: "Risk", to: "risk" },
    { label: "Quality", to: "quality" },
    { label: "Documentation", to: "docs" },
    { label: "Pull requests", to: "pulls" },
  ];

  return (
    <>
      <PageHeader title="Overview" />
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
          <section className="fade-up">
            <h2 className="font-mono text-2xl font-semibold tracking-tight">{data.name}</h2>
            <a
              href={data.url}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-block text-[15px] text-muted hover:text-accent hover:underline"
            >
              {data.url}
            </a>
          </section>

          <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {stats.map((s, i) => (
              <div
                key={s.label}
                className="fade-up rounded-lg border border-line bg-surface p-5"
                style={{ animationDelay: `${60 + i * 70}ms` }}
              >
                <div className="text-[14px] text-muted">{s.label}</div>
                <div className="mt-2 font-mono text-3xl font-semibold tabular-nums">
                  <CountUp value={s.value} />
                </div>
              </div>
            ))}
          </section>

          <section
            className="fade-up rounded-lg border border-line bg-surface p-5"
            style={{ animationDelay: "300ms" }}
          >
            <div className="flex items-baseline justify-between">
              <h3 className="text-base font-semibold">Languages</h3>
              <span className="text-[14px] text-muted">
                {data.test_files} test files ({testShare}% of files)
              </span>
            </div>
            <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-white/10">
              {data.languages.map((l, i) => (
                <div
                  key={l.language}
                  className="bar-grow h-2"
                  style={{
                    width: `${(l.lines / totalLines) * 100}%`,
                    background: LANG_COLORS[i % LANG_COLORS.length],
                  }}
                />
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
              {data.languages.map((l, i) => (
                <span key={l.language} className="flex items-center gap-2 text-muted">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: LANG_COLORS[i % LANG_COLORS.length] }}
                  />
                  <span className="capitalize text-ink">{l.language}</span>
                  <span className="font-mono tabular-nums">
                    {Math.round((l.lines / totalLines) * 100)}%
                  </span>
                </span>
              ))}
            </div>
          </section>
          <RiskTrend repoId={repoId} />
          <div className="grid gap-4 md:grid-cols-2">
            <section
              className="fade-up rounded-lg border border-line bg-surface p-5"
              style={{ animationDelay: "380ms" }}
            >
              <h3 className="mb-4 text-base font-semibold">Largest files</h3>
              <BarList rows={data.largest_files} labelKey="path" valueKey="lines" unit="lines" />
            </section>
            <section
              className="fade-up rounded-lg border border-line bg-surface p-5"
              style={{ animationDelay: "440ms" }}
            >
              <h3 className="mb-4 text-base font-semibold">Most depended-on files</h3>
              {data.most_depended_on.length === 0 ? (
                <p className="text-[15px] text-muted">No dependencies found.</p>
              ) : (
                <BarList
                  rows={data.most_depended_on}
                  labelKey="path"
                  valueKey="count"
                  unit="imports"
                />
              )}
            </section>
          </div>

          <section
            className="fade-up grid grid-cols-2 gap-3 md:grid-cols-3"
            style={{ animationDelay: "500ms" }}
          >
            {links.map((l) => (
              <Link
                key={l.to}
                to={`/repos/${repoId}/${l.to}`}
                className="card-hover rounded-lg border border-line bg-surface px-4 py-3 text-[15px] font-medium hover:text-accent"
              >
                {l.label}
              </Link>
            ))}
          </section>
        </div>
      </div>
    </>
  );
}