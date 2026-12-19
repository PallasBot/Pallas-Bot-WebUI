import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import Graph from "graphology";
import forceAtlas2 from "graphology-layout-forceatlas2";
import { Maximize, Minus, Plus, X } from "lucide-react";
import AiSearchInput from "@/components/ai/AiSearchInput";
import TruncatedText from "@/components/TruncatedText";
import type { MemoryGraphLink, MemoryGraphNode } from "@/api/memoryGraphApi";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Pos = { x: number; y: number };

function seedRing(nodes: MemoryGraphNode[], width: number, height: number): Record<string, Pos> {
  const cx = width / 2;
  const cy = height / 2;
  const n = Math.max(nodes.length, 1);
  const radius = Math.min(width, height) * 0.36;
  const out: Record<string, Pos> = {};
  nodes.forEach((node, i) => {
    if (n === 1) {
      out[node.id] = { x: cx, y: cy };
      return;
    }
    const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
    out[node.id] = {
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle),
    };
  });
  return out;
}

function layoutForce(nodes: MemoryGraphNode[], edges: MemoryGraphLink[], width: number, height: number): Record<string, Pos> {
  if (!nodes.length) return {};
  if (nodes.length === 1) {
    return { [nodes[0].id]: { x: width / 2, y: height / 2 } };
  }

  const seed = seedRing(nodes, width, height);
  const graph = new Graph({ multi: false, type: "undirected" });
  for (const node of nodes) {
    const p = seed[node.id] ?? { x: width / 2, y: height / 2 };
    graph.addNode(node.id, { x: p.x, y: p.y });
  }
  for (const edge of edges) {
    if (!graph.hasNode(edge.source) || !graph.hasNode(edge.target)) continue;
    if (edge.source === edge.target) continue;
    const key = `${edge.source}::${edge.target}`;
    if (graph.hasEdge(key) || graph.hasEdge(`${edge.target}::${edge.source}`)) continue;
    try {
      graph.addEdgeWithKey(key, edge.source, edge.target);
    } catch {
      // ignore duplicate
    }
  }

  const iterations = Math.min(200, Math.max(40, nodes.length * 8));
  forceAtlas2.assign(graph, {
    iterations,
    settings: {
      ...forceAtlas2.inferSettings(graph),
      gravity: 1,
      scalingRatio: 8,
      barnesHutOptimize: nodes.length > 80,
    },
  });

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const raw: Record<string, Pos> = {};
  graph.forEachNode((id, attrs) => {
    const x = Number(attrs.x) || 0;
    const y = Number(attrs.y) || 0;
    raw[id] = { x, y };
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  });

  const pad = 44;
  const spanX = Math.max(maxX - minX, 1);
  const spanY = Math.max(maxY - minY, 1);
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
  const out: Record<string, Pos> = {};
  for (const [id, p] of Object.entries(raw)) {
    out[id] = {
      x: (width - spanX * scale) / 2 + (p.x - minX) * scale,
      y: (height - spanY * scale) / 2 + (p.y - minY) * scale,
    };
  }
  return out;
}

function kindColor(kind: string): string {
  if (kind === "person") return "var(--chart-2, #3b82f6)";
  if (kind === "bot") return "var(--chart-1, #8b5cf6)";
  if (kind === "category") return "var(--chart-4, #f59e0b)";
  return "var(--chart-3, #10b981)";
}

export function memoryNodeKindLabel(kind?: string): string {
  if (kind === "person") return "人物";
  if (kind === "bot") return "机器人";
  if (kind === "category") return "分类";
  if (!kind || kind === "concept") return "概念";
  return kind;
}

const LEGEND = [
  { kind: "person", label: "人物" },
  { kind: "bot", label: "机器人" },
  { kind: "category", label: "分类" },
  { kind: "concept", label: "概念 / 其他" },
];

const ZERO_PAN = { x: 0, y: 0 };

function displayLabel(node: MemoryGraphNode): string {
  const chars = Array.from(node.label || node.id);
  return chars.length > 12 ? `${chars.slice(0, 11).join("")}…` : chars.join("");
}

/** Keep labels at readable screen sizes, with selected/search results taking priority. */
function visibleLabelIds(
  nodes: MemoryGraphNode[],
  positions: Record<string, Pos>,
  radius: (id: string) => number,
  priority: (id: string) => number,
  width: number,
  height: number,
) {
  const labels = new Set<string>();
  const boxes: { left: number; right: number; top: number; bottom: number }[] = [];
  for (const node of [...nodes].sort((a, b) => priority(b.id) - priority(a.id))) {
    const p = positions[node.id];
    if (!p || p.x < 0 || p.y < 0 || p.x > width || p.y > height) continue;
    const half = Array.from(displayLabel(node)).length * 6 + 4;
    const y = p.y + radius(node.id) + 15;
    const x = Math.max(half, Math.min(width - half, p.x));
    const box = { left: x - half, right: x + half, top: y - 13, bottom: y + 2 };
    if (box.bottom > height || boxes.some((b) => b.left < box.right && b.right > box.left && b.top < box.bottom && b.bottom > box.top)) continue;
    boxes.push(box);
    labels.add(node.id);
  }
  return labels;
}

/** ForceAtlas2 graph with a responsive viewport, semantic legend and local relationship inspection. */
export default function MemoryForceGraph({
  nodes,
  edges,
  className,
}: {
  nodes: MemoryGraphNode[];
  edges: MemoryGraphLink[];
  className?: string;
}) {
  const [active, setActive] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Pos>(ZERO_PAN);
  const [nodeQuery, setNodeQuery] = useState("");
  const [showResults, setShowResults] = useState(false);
  const details = useRef<HTMLElement>(null);
  useEffect(() => {
    if (active && details.current) {
      details.current.scrollTop = 0;
      details.current.focus({ preventScroll: true });
    }
  }, [active]);
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; origin: Pos } | null>(null);
  const [size, setSize] = useState({ width: 640, height: 400 });
  const { width, height } = size;

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const measure = () => {
      const next = { width: element.clientWidth, height: element.clientHeight };
      if (!element.clientWidth || !element.clientHeight) return;
      setSize((old) => old.width === next.width && old.height === next.height ? old : next);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [nodes.length > 0]);

  const pos = useMemo(() => layoutForce(nodes, edges, width, height), [nodes, edges, width, height]);
  const degree = useMemo(() => {
    const result = new Map<string, number>();
    for (const edge of edges) {
      result.set(edge.source, (result.get(edge.source) ?? 0) + 1);
      if (edge.source !== edge.target) result.set(edge.target, (result.get(edge.target) ?? 0) + 1);
    }
    return result;
  }, [edges]);

  const matchIds = useMemo(() => {
    const needle = showResults && nodeQuery.trim().toLowerCase();
    if (!needle) return null;
    return new Set(
      nodes
        .filter((n) => [n.label, n.id, n.summary].some((value) => value?.toLowerCase().includes(needle)))
        .map((n) => n.id),
    );
  }, [nodeQuery, nodes, showResults]);

  const nodeMap = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const activeNode = active ? nodeMap.get(active) : undefined;
  const selectedEdges = useMemo(
    () => activeNode ? edges.filter((edge) => edge.source === activeNode.id || edge.target === activeNode.id) : [],
    [activeNode, edges],
  );
  const activeEdgeIds = new Set(selectedEdges.map((edge) => edge.id));
  const relatedNodeIds = new Set(selectedEdges.flatMap((edge) => [edge.source, edge.target]));

  const radius = (id: string) => activeNode?.id === id ? 12 : 6 + Math.min(5, Math.sqrt(degree.get(id) ?? 0));
  const priority = (id: string) => (activeNode?.id === id ? 10000 : matchIds?.has(id) ? 1000 : relatedNodeIds.has(id) ? 500 : 0) + (degree.get(id) ?? 0);
  const center = activeNode ? pos[activeNode.id] : null;
  const projected = Object.fromEntries(Object.entries(pos).map(([id, p]) => [id, {
    x: width / 2 + (p.x - (center?.x ?? width / 2)) * zoom + pan.x,
    y: height / 2 + (p.y - (center?.y ?? height / 2)) * zoom + pan.y,
  }]));
  const labelIds = visibleLabelIds(nodes.filter(n => zoom >= 1 || priority(n.id) >= 3), projected, radius, priority, width, height);
  const litNode = (id: string) => activeNode
    ? activeNode.id === id || relatedNodeIds.has(id) || Boolean(matchIds?.has(id))
    : !matchIds || matchIds.has(id);

  const selectAndCenter = (id: string | null) => {
    setShowResults(false);
    setActive(id);
    setPan(ZERO_PAN);
  };

  function startPan(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || (event.pointerType === "touch" && zoom <= 1)
      || (event.target as Element).closest('[role="button"]')) return;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, origin: pan };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function movePan(event: PointerEvent<SVGSVGElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    setPan({ x: current.origin.x + event.clientX - current.x, y: current.origin.y + event.clientY - current.y });
  }

  function endPan(event: PointerEvent<SVGSVGElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  if (!nodes.length) {
    return <p className="rounded-pallas-md border border-dashed p-6 text-center text-sm text-muted-foreground">当前范围没有可显示的节点；可以在「实体」中添加，或从记忆条目抽取</p>;
  }

  return (
    <div className={cn("memory-map__stage", className)} onKeyDown={(event) => {
      if (event.key !== "Escape") return;
      if (matchIds) setShowResults(false);
      else selectAndCenter(null);
    }}>
      <div className="memory-map__search" onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setShowResults(false);
      }}>
        <AiSearchInput
          onFocus={() => setShowResults(true)}
          onClick={() => setShowResults(true)}
          placeholder="搜索节点…"
          aria-label="搜索图谱节点"
          value={nodeQuery}
          onValueChange={value => { setNodeQuery(value); setShowResults(true); }}
        />
        {matchIds && (
          <div className="memory-map__results" aria-label="匹配的节点">
            <div role="status" className="px-2 py-1 text-xs text-muted-foreground">匹配 {matchIds.size} 个节点</div>
            {nodes.filter(node => matchIds.has(node.id)).map(node => (
              <Button key={node.id} size="sm" variant="ghost" className="w-full justify-start" aria-pressed={activeNode?.id === node.id}
                onClick={() => selectAndCenter(node.id)}>
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: kindColor(node.kind) }} />
                <span className="truncate">{node.label || node.id}</span>
              </Button>
            ))}
          </div>
        )}
      </div>
      <div className="memory-map__canvas">
        <div className="memory-map__zoom">
          <Button type="button" size="sm" variant="outline" className="h-9 w-9 p-0" aria-label="缩小"
            disabled={zoom <= 0.5} onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}>
            <Minus className="size-4" />
          </Button>
          <span className="w-10 text-center text-xs tabular-nums text-muted-foreground">{Math.round(zoom * 100)}%</span>
          <Button type="button" size="sm" variant="outline" className="h-9 w-9 p-0" aria-label="放大"
            disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}>
            <Plus className="size-4" />
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-9 w-9 p-0" aria-label="重置缩放" title="适应视图"
            onClick={() => { setZoom(1); selectAndCenter(null); }}>
            <Maximize className="size-4" />
          </Button>
        </div>
        <div ref={viewport} className="memory-map__viewport">
          <svg viewBox={`0 0 ${width} ${height}`} className={cn("h-full w-full select-none cursor-grab active:cursor-grabbing", zoom > 1 ? "touch-none" : "touch-pan-y")}
            role="group" aria-label="记忆关系图"
            onPointerDown={startPan} onPointerMove={movePan} onPointerUp={endPan}
            onPointerCancel={endPan} onLostPointerCapture={() => { drag.current = null; }}>
            {edges.map((edge) => {
              const a = projected[edge.source];
              const b = projected[edge.target];
              if (!a || !b) return null;
              const selected = activeEdgeIds.has(edge.id);
              const lit = activeNode ? selected : !matchIds || matchIds.has(edge.source) || matchIds.has(edge.target);
              return (
                <line key={edge.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor"
                  className={cn("pointer-events-none", selected ? "text-primary" : "text-foreground")}
                  opacity={selected ? 0.85 : lit ? 0.16 : 0.04}
                  strokeWidth={selected ? 2 : 1.2} strokeLinecap="round" />
              );
            })}
            {[...nodes].sort((a, b) => priority(a.id) - priority(b.id)).map((node) => {
              const p = projected[node.id];
              if (!p) return null;
              const lit = litNode(node.id);
              const focused = activeNode?.id === node.id;
              const r = radius(node.id);
              const label = displayLabel(node);
              const half = Array.from(label).length * 6 + 4;
              const labelX = Math.max(half, Math.min(width - half, p.x));
              return (
                <g key={node.id} className="group cursor-pointer outline-none"
                  role="button" tabIndex={0} aria-label={`查看节点：${node.label || node.id}`} aria-pressed={focused}
                  onClick={() => selectAndCenter(focused ? null : node.id)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    selectAndCenter(focused ? null : node.id);
                  }}>
                  <title>{node.label || node.id} · {memoryNodeKindLabel(node.kind)}</title>
                  <circle cx={p.x} cy={p.y} r={Math.max(r + 5, 16)} fill="transparent" />
                  <circle cx={p.x} cy={p.y} r={r + 4} fill="none" stroke="currentColor" strokeWidth={2}
                    className={cn("text-primary", focused || matchIds?.has(node.id) ? "opacity-90" : "opacity-0 group-hover:opacity-50 group-focus-visible:opacity-100")} />
                  <circle cx={p.x} cy={p.y} r={r} fill={kindColor(node.kind)} opacity={lit ? 1 : 0.2}
                    stroke="var(--card)" strokeWidth={1.5} />
                  {labelIds.has(node.id) && (lit || (!activeNode && !matchIds)) ? (
                    <text x={labelX} y={p.y + r + 15} textAnchor="middle"
                      className={cn("pointer-events-none fill-current text-foreground text-[12px]", focused ? "font-semibold" : "font-medium")}
                      style={{ paintOrder: "stroke", stroke: "var(--card)", strokeWidth: 4, strokeLinejoin: "round" }}>
                      {label}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
        </div>
        <div className="memory-map__legend text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2" aria-label="节点图例">
            {LEGEND.map(({ kind, label }) => (
              <span key={kind} className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: kindColor(kind) }} aria-hidden="true" />{label}
              </span>
            ))}
          </div>
        </div>
      </div>
      {activeNode ? (
        <section ref={details} tabIndex={-1} className="memory-map__details space-y-3 text-sm" aria-label="节点详情">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 break-words">
              <div className="flex flex-wrap items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: kindColor(activeNode.kind) }} aria-hidden="true" />
                <h4 className="font-semibold">{activeNode.label || activeNode.id}</h4>
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {memoryNodeKindLabel(activeNode.kind)}{activeNode.is_speaker ? " · 发言者" : ""} · {selectedEdges.length} 条关联
              </div>
            </div>
            <Button type="button" size="sm" variant="ghost" className="shrink-0" aria-label="取消选中" onClick={() => selectAndCenter(null)}>
              <X className="size-4" />
            </Button>
          </div>
          {activeNode.summary ? <TruncatedText text={activeNode.summary} lines={2} /> : null}
          <div className="border-t border-t-[var(--surface-divider)] pt-2">
            <h5 className="text-xs font-medium text-muted-foreground">图中关联 · {selectedEdges.length}</h5>
            {selectedEdges.length ? (
              <ul className="mt-1 divide-y divide-[var(--surface-divider)]">
                {selectedEdges.map((edge) => {
                  const other = edge.source === activeNode.id ? edge.target : edge.source;
                  return (
                    <li key={edge.id} className="break-words py-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <span>{edge.source_name || nodeMap.get(edge.source)?.label || edge.source} → {edge.target_name || nodeMap.get(edge.target)?.label || edge.target}</span>
                        {other !== activeNode.id && nodeMap.has(other) ? (
                          <button type="button" className="font-medium text-primary underline-offset-2 hover:underline"
                            onClick={() => selectAndCenter(other)}>定位{nodeMap.get(other)?.label || other}</button>
                        ) : null}
                      </div>
                      {edge.fact ? <TruncatedText text={edge.id.startsWith("catlink:") ? (edge.fact === "member_of" ? "属于该分类" : "是下级分类") : edge.fact} lines={2} /> : null}
                    </li>
                  );
                })}
              </ul>
            ) : <p className="mt-1 text-xs text-muted-foreground">当前视图没有与该节点相连的关系</p>}
          </div>
        </section>
      ) : null}
    </div>
  );
}
