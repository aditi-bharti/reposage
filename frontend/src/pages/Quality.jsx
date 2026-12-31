import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { getQuality } from "../api";

const baseName = (p) => p.split("/").pop();

function Card({ label, value, hint }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-4 py-3">
      <div className="text-[14px] text-muted">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums">{value}</div>
      {hint && <div className="mt-0.5 text-[13px] text-faint">{hint}</div>}
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section className="rounded-lg border border-line bg-surface">
      <div className="border-b border-line px-5 py-3 text-base font-semibold">{title}</div>
      {children}
    </section>
  );
}

export default function Quality() {
  const { repoId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    setError("");
    getQuality(repoId).then(setData).catch((e) => setError(e.message));
  }, [repoId]);

  const s = data?.summary;
  const maxCount = Math.max(1, ...(data?.histogram || []).map((b) => b.count));

  return (
    <>
      <PageHeader title="Code quality" />
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-6xl space-y-6 px-6 py-6">
          {error && <p className="text-[15px] text-danger">{error}</p>}
          {!error && !data && <p className="text-[15px] text-muted">Analyzing...</p>}
          {s && s.files === 0 && (
            <p className="text-[15px] text-muted">This repository has no supported source files.</p>
          )}
          {s && s.files > 0 && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <Card label="Maintainability" value={`${s.grade}  ${s.score}`} hint="out of 100" />
                <Card label="Code lines" value={s.nloc.toLocaleString()} hint={`${s.files} files`} />
                <Card label="Functions" value={s.functions.toLocaleString()} />
                <Card label="Avg complexity" value={s.avg_complexity} hint={`max ${s.max_complexity}`} />
                <Card label="Complex functions" value={s.complex_functions} hint="complexity above 10" />
                <Card label="Duplication" value={`${s.duplication_pct}%`} hint={`${s.long_functions} functions over 50 lines`} />
              </div>

              <Section title="Function complexity">
                <div className="space-y-2 px-5 py-4">
                  {data.histogram.map((b) => (
                    <div key={b.label} className="flex items-center gap-3 text-[15px]">
                      <span className="w-12 shrink-0 text-muted">{b.label}</span>
                      <div className="h-4 flex-1 rounded bg-canvas">
                        <div
                          className="h-4 rounded bg-accent"
                          style={{ width: `${(b.count / maxCount) * 100}%` }}
                        />
                      </div>
                      <span className="w-12 shrink-0 text-right tabular-nums">{b.count}</span>
                    </div>
                  ))}
                </div>
              </Section>

              <Section title="Most complex functions">
                <table className="w-full text-left text-[15px]">
                  <thead>
                    <tr className="border-b border-line text-[14px] text-muted">
                      <th className="px-5 py-2 font-medium">Function</th>
                      <th className="px-5 py-2 font-medium">File</th>
                      <th className="px-5 py-2 text-right font-medium">Line</th>
                      <th className="px-5 py-2 text-right font-medium">Complexity</th>
                      <th className="px-5 py-2 text-right font-medium">Lines</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.hotspots.map((h) => (
                      <tr key={`${h.path}:${h.line}`} className="border-b border-line last:border-0 hover:bg-canvas">
                        <td className="px-5 py-2 font-mono text-[14px]">{h.name}</td>
                        <td className="px-5 py-2 font-mono text-[14px] text-muted" title={h.path}>
                          {baseName(h.path)}
                        </td>
                        <td className="px-5 py-2 text-right tabular-nums text-muted">{h.line}</td>
                        <td className="px-5 py-2 text-right tabular-nums">{h.complexity}</td>
                        <td className="px-5 py-2 text-right tabular-nums text-muted">{h.nloc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Section>

              <Section title="Folders">
                <table className="w-full text-left text-[15px]">
                  <thead>
                    <tr className="border-b border-line text-[14px] text-muted">
                      <th className="px-5 py-2 font-medium">Folder</th>
                      <th className="px-5 py-2 text-right font-medium">Files</th>
                      <th className="px-5 py-2 text-right font-medium">Code lines</th>
                      <th className="px-5 py-2 text-right font-medium">Avg complexity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.folders.map((f) => (
                      <tr key={f.folder} className="border-b border-line last:border-0 hover:bg-canvas">
                        <td className="px-5 py-2 font-mono text-[14px]" title={f.folder}>
                          {f.folder.split("/").slice(-3).join("/")}
                        </td>
                        <td className="px-5 py-2 text-right tabular-nums text-muted">{f.files}</td>
                        <td className="px-5 py-2 text-right tabular-nums">{f.nloc.toLocaleString()}</td>
                        <td className="px-5 py-2 text-right tabular-nums">{f.avg_complexity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Section>

              <Section title="Duplicated code">
                {data.duplicates.length === 0 ? (
                  <p className="px-5 py-6 text-[15px] text-muted">No duplicated blocks found.</p>
                ) : (
                  <table className="w-full text-left text-[15px]">
                    <thead>
                      <tr className="border-b border-line text-[14px] text-muted">
                        <th className="px-5 py-2 font-medium">File</th>
                        <th className="px-5 py-2 font-medium">Shares code with</th>
                        <th className="px-5 py-2 text-right font-medium">About lines</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.duplicates.map((d) => (
                        <tr key={`${d.a}|${d.b}`} className="border-b border-line last:border-0 hover:bg-canvas">
                          <td className="px-5 py-2 font-mono text-[14px]" title={d.a}>{baseName(d.a)}</td>
                          <td className="px-5 py-2 font-mono text-[14px]" title={d.b}>{baseName(d.b)}</td>
                          <td className="px-5 py-2 text-right tabular-nums">{d.lines}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Section>

              <p className="pb-2 text-[14px] text-muted">
                Score = 100 minus penalties for functions over 50 lines, functions with complexity above 10,
                and duplicated code. Test files are excluded.
              </p>
            </>
          )}
        </div>
      </div>
    </>
  );
}