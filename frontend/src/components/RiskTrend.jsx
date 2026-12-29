import { useEffect, useState } from "react";
import { getRiskHistory } from "../api";

export default function RiskTrend({ repoId }) {
  const [points, setPoints] = useState([]);

  useEffect(() => {
    setPoints([]);
    getRiskHistory(repoId).then(setPoints).catch(() => {});
  }, [repoId]);

  const max = Math.max(...points.map((p) => p.average), 1);
  const x = (i) => (points.length === 1 ? 300 : 10 + (i * 580) / (points.length - 1));
  const y = (v) => 110 - (v / max) * 100;
  const last = points[points.length - 1];

  return (
    <section className="rounded-lg border border-line bg-surface p-5">
      <h3 className="text-sm font-semibold">Risk trend</h3>
      {!last ? (
        <p className="mt-2 text-[13px] text-muted">Open the Risk page once to start the trend.</p>
      ) : (
        <>
          <svg viewBox="0 0 600 120" className="mt-3 w-full text-accent">
            <polyline
              points={points.map((p, i) => `${x(i)},${y(p.average)}`).join(" ")}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
            {points.map((p, i) => (
              <circle key={i} cx={x(i)} cy={y(p.average)} r="4" fill="currentColor">
                <title>{`${p.commit}: ${p.average}% average, ${p.flagged} files at 20% or more`}</title>
              </circle>
            ))}
          </svg>
          <p className="mt-2 font-mono text-xs text-muted">
            Latest: {last.average}% average risk, {last.flagged} files at 20% or more
          </p>
        </>
      )}
    </section>
  );
}