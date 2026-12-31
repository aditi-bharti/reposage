import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Background, Controls, MarkerType, ReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import dagre from "@dagrejs/dagre";
import { Search, X } from "lucide-react";
import PageHeader from "../components/PageHeader";
import { getFileGraph, getGraph } from "../api";

const NODE_W = 190;
const NODE_H = 34;
const OVERVIEW_SIZES = [15, 30, 60];

const baseName = (p) => p.split("/").pop();

function layout(nodes, edges) {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: "LR", nodesep: 12, ranksep: 60 });
  g.setDefaultEdgeLabel(() => ({}));
  nodes.forEach((n) => g.setNode(n.id, { width: NODE_W, height: NODE_H }));
  edges.forEach((e) => g.setEdge(e.source, e.target));
  dagre.layout(g);
  return nodes.map((n) => {
    const p = g.node(n.id);
    return { ...n, position: { x: p.x - NODE_W / 2, y: p.y - NODE_H / 2 } };
  });
}

function PathList({ title, items, onPick }) {
  if (!items.length) return null;
  return (
    <div className="border-b border-line px-4 py-3">
      <div className="mb-1.5 text-[14px] font-medium text-muted">
        {title} ({items.length})
      </div>
      <ul className="max-h-44 space-y-0.5 overflow-y-auto">
        {items.map((p) => (
          <li key={p}>
            <button
              type="button"
              onClick={() => onPick(p)}
              title={p}
              className="block w-full truncate rounded px-1.5 py-0.5 text-left font-mono text-[14px] text-accent hover:bg-canvas"
            >
              {baseName(p)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Graph() {
  const { repoId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [focus, setFocus] = useState(null);
  const [detail, setDetail] = useState(null);
  const [size, setSize] = useState(OVERVIEW_SIZES[0]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    setData(null);
    setFocus(null);
    setDetail(null);
    setError("");
    getGraph(repoId).then(setData).catch((e) => setError(e.message));
  }, [repoId]);

  useEffect(() => {
    if (!focus) {
      setDetail(null);
      return;
    }
    getFileGraph(repoId, focus).then(setDetail).catch(() => setDetail(null));
  }, [repoId, focus]);

  const byId = useMemo(() => new Map((data?.nodes || []).map((n) => [n.id, n])), [data]);
  const inCycle = useMemo(() => new Set((data?.cycles || []).flat()), [data]);
  const maxDependents = useMemo(
    () => Math.max(1, ...(data?.nodes || []).map((n) => n.dependents)),
    [data]
  );

  const visibleIds = useMemo(() => {
    if (!data) return new Set();
    if (focus) {
      const ids = new Set([focus]);
      data.edges.forEach((e) => {
        if (e.source === focus) ids.add(e.target);
        if (e.target === focus) ids.add(e.source);
      });
      return ids;
    }
    const top = [...data.nodes]
      .sort((a, b) => b.dependents - a.dependents || b.dependencies - a.dependencies)
      .slice(0, size);
    return new Set(top.map((n) => n.id));
  }, [data, focus, size]);

  const { nodes, edges } = useMemo(() => {
    if (!data) return { nodes: [], edges: [] };
    const rawEdges = data.edges.filter(
      (e) =>
        visibleIds.has(e.source) &&
        visibleIds.has(e.target) &&
        (!focus || e.source === focus || e.target === focus)
    );
    const rawNodes = [...visibleIds].map((id) => {
      const n = byId.get(id);
      const ratio = n.dependents / maxDependents;
      const isFocus = id === focus;
      const borderColor = isFocus
        ? "var(--color-accent)"
        : inCycle.has(id)
          ? "var(--color-danger)"
          : "var(--color-line-strong)";
      return {
        id,
        data: { label: `${baseName(id)}  ${n.dependents}` },
        draggable: false,
        style: {
          width: NODE_W,
          height: NODE_H,
          padding: "0 8px",
          display: "flex",
          alignItems: "center",
          fontSize: 12,
          fontFamily: "var(--font-mono)",
          color: "var(--color-ink)",
          borderRadius: 6,
          border: `1px solid ${borderColor}`,
          boxShadow: isFocus ? "0 0 0 1px var(--color-accent)" : "none",
          background: `rgba(31, 95, 209, ${(0.03 + ratio * 0.27).toFixed(3)})`,
          overflow: "hidden",
          whiteSpace: "nowrap",
          textOverflow: "ellipsis",
        },
      };
    });
    const laid = layout(rawNodes, rawEdges).map((n) => ({
      ...n,
      sourcePosition: "right",
      targetPosition: "left",
    }));
    const flowEdges = rawEdges.map((e) => {
      const hot = focus && (e.source === focus || e.target === focus);
      return {
        id: `${e.source}->${e.target}`,
        source: e.source,
        target: e.target,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 14,
          height: 14,
          color: hot ? "#1f5fd1" : "#b7bdc8",
        },
        style: { stroke: hot ? "#1f5fd1" : "#cdd2da", strokeWidth: hot ? 1.5 : 1 },
      };
    });
    return { nodes: laid, edges: flowEdges };
  }, [data, visibleIds, byId, maxDependents, focus, inCycle]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !data) return [];
    return data.nodes.filter((n) => n.id.toLowerCase().includes(q)).slice(0, 8);
  }, [query, data]);

  function pick(path) {
    setFocus(path);
    setQuery("");
  }

  const hasData = data && data.nodes.length > 0;

  return (
    <>
      <PageHeader title="Dependency graph">
        {data && (
          <span className="text-[14px] text-muted">
            {data.nodes.length} files, {data.edges.length} dependencies
            {data.cycles.length ? `, ${data.cycles.length} circular groups` : ""}
          </span>
        )}
      </PageHeader>

      <div className="flex min-h-0 flex-1">
        <section className="relative flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-3 border-b border-line bg-surface px-4 py-2">
            <div className="relative w-72">
              <Search size={14} className="absolute left-2.5 top-2.5 text-faint" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find a file"
                spellCheck={false}
                className="h-8 w-full rounded-md border border-line-strong bg-surface pl-8 pr-2 font-mono text-[14px] outline-none placeholder:text-faint focus:border-accent focus:ring-1 focus:ring-accent"
              />
              {matches.length > 0 && (
                <ul className="absolute z-10 mt-1 max-h-64 w-full overflow-auto rounded-md border border-line bg-surface shadow-sm">
                  {matches.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => pick(m.id)}
                        className="block w-full truncate px-3 py-1.5 text-left font-mono text-[14px] hover:bg-canvas"
                      >
                        {m.id}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {focus ? (
              <button
                type="button"
                onClick={() => setFocus(null)}
                className="flex h-8 items-center gap-1.5 rounded-md border border-line-strong px-3 text-[15px] hover:bg-canvas"
              >
                <X size={14} />
                Back to overview
              </button>
            ) : (
              <label className="flex items-center gap-2 text-[15px] text-muted">
                Show top
                <select
                  value={size}
                  onChange={(e) => setSize(Number(e.target.value))}
                  className="h-8 rounded-md border border-line-strong bg-surface px-2 text-[15px] text-ink outline-none"
                >
                  {OVERVIEW_SIZES.map((s) => (
                    <option key={s} value={s}>
                      {s} files
                    </option>
                  ))}
                </select>
                by dependents
              </label>
            )}
          </div>

          <div className="min-h-0 flex-1 bg-canvas">
            {error && <p className="p-6 text-[15px] text-danger">{error}</p>}
            {!error && !data && <p className="p-6 text-[15px] text-muted">Loading...</p>}
            {data && !hasData && (
              <p className="p-6 text-[15px] text-muted">This repository has no supported source files.</p>
            )}
            {hasData && (
              <ReactFlow
                key={focus || `overview-${size}`}
                nodes={nodes}
                edges={edges}
                fitView
                fitViewOptions={{ padding: 0.15, minZoom: 0.6, maxZoom: 1.2 }}
                minZoom={0.1}
                nodesDraggable={false}
                nodesConnectable={false}
                onNodeClick={(_, node) => setFocus(node.id)}
                proOptions={{ hideAttribution: true }}
              >
                <Background color="#e3e6eb" gap={20} />
                <Controls showInteractive={false} />
              </ReactFlow>
            )}
          </div>
        </section>

        <aside className="hidden w-[360px] shrink-0 flex-col overflow-y-auto border-l border-line bg-surface lg:flex">
          <div className="flex h-10 shrink-0 items-center border-b border-line px-4 text-[14px] font-medium text-muted">
            {focus ? "Selected file" : "Most depended-on files"}
          </div>
          {!focus && data?.cycles.length > 0 && (
            <div className="shrink-0 border-b border-line">
              <p className="px-4 pt-3 text-[15px] font-medium text-danger">
                Warning: {data.cycles.length} circular dependency group(s)
              </p>
              <div className="max-h-64 overflow-y-auto">
                {data.cycles.map((group, i) => (
                  <PathList key={group[0]} title={`Group ${i + 1}`} items={group} onPick={pick} />
                ))}
              </div>
            </div>
          )}
          {focus && detail ? (
            <>
              <div className="border-b border-line px-4 py-3">
                <div className="break-all font-mono text-[14px]">{detail.path}</div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  {[
                    ["Used by", detail.dependents.length],
                    ["Uses", detail.dependencies.length],
                    ["Affects", detail.blast_radius],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-md border border-line py-2">
                      <div className="text-base font-semibold tabular-nums">{value}</div>
                      <div className="text-[13px] text-muted">{label}</div>
                    </div>
                  ))}
                </div>
                {detail.in_cycle && (
                  <p className="mt-3 text-[14px] text-danger">Part of a circular dependency group.</p>
                )}
              </div>
              <PathList title="Used by" items={detail.dependents} onPick={pick} />
              <PathList title="Uses" items={detail.dependencies} onPick={pick} />
              <PathList title="Tests that import it" items={detail.tested_by} onPick={() => {}} />
            </>
          ) : focus ? (
            <p className="p-4 text-[15px] text-muted">Loading...</p>
          ) : hasData ? (
            <ul className="py-1">
              {[...data.nodes]
                .sort((a, b) => b.dependents - a.dependents)
                .slice(0, 15)
                .map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => pick(n.id)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-1.5 text-left hover:bg-canvas"
                    >
                      <span className="truncate font-mono text-[14px]" title={n.id}>
                        {baseName(n.id)}
                      </span>
                      <span className="shrink-0 text-[14px] tabular-nums text-muted">{n.dependents}</span>
                    </button>
                  </li>
                ))}
            </ul>
          ) : null}
        </aside>
      </div>
    </>
  );
}