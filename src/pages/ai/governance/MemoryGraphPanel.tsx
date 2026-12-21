import { useEffect, useMemo, useRef, useState } from "react";
import { Expand, Shrink, Settings2, GitBranch } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { fetchMemoryGraph } from "@/api/memoryGraphApi";
import MemoryForceGraph from "@/components/ai/MemoryForceGraph";
import StateBlock from "@/components/StateBlock";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import "./MemoryGraphPanel.css";

/** Mounted only when inspecting the graph; query scope belongs to this panel. */
export default function MemoryGraphPanel({ bot, group, scopeName, graphScopeName, settingsHref }: {
  bot: number;
  group: number | null;
  scopeName: string;
  graphScopeName: string;
  settingsHref: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === panel.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  async function toggleFullscreen() {
    setFailed(false);
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await panel.current?.requestFullscreen();
    } catch {
      setFailed(true);
    }
  }
  const graphQ = useQuery({
    queryKey: ["memory-graph", bot || null, group],
    queryFn: () => fetchMemoryGraph({ botId: bot, groupId: group }),
  });
  const graphNodes = graphQ.data?.nodes;
  const graphEdges = graphQ.data?.edges;
  const graphLinksOnScreen = useMemo(() => {
    const ids = new Set(graphNodes?.map((node) => node.id));
    return graphEdges?.filter((link) => ids.has(link.source) && ids.has(link.target)) ?? [];
  }, [graphNodes, graphEdges]);
  const data = graphQ.data;
  return (
    <Card ref={panel} className="memory-map">
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 border-b px-3 py-2">
        <CardTitle className="flex min-w-0 items-center gap-1.5 text-base"><PanelTitleIcon icon={GitBranch} />知识图谱</CardTitle>
        <div className="memory-map__actions">
          <Button asChild variant="outline" size="sm">
            <Link to={settingsHref} aria-label="图谱设置"><Settings2 className="size-4" /><span>图谱设置</span></Link>
          </Button>
          {document.fullscreenEnabled && (
            <Button variant="outline" size="sm" aria-label={fullscreen ? "退出全屏" : "全屏"} onClick={toggleFullscreen}>
              {fullscreen ? <Shrink className="size-4" /> : <Expand className="size-4" />}
            </Button>
          )}
        </div>
      </CardHeader>
      <StateBlock loading={graphQ.isLoading} error={graphQ.error}>
        <MemoryForceGraph key={`${bot}:${group ?? "all"}`} nodes={graphNodes ?? []} edges={graphLinksOnScreen} />
      </StateBlock>
      <footer className="border-t px-3 py-2 text-xs text-muted-foreground">
        {data ? `${graphScopeName} · ${data.nodes.length} 个节点${data.total_nodes > data.nodes.length ? ` / 共 ${data.total_nodes}` : ""} · ${graphLinksOnScreen.length} 条连线${data.total_edges > graphLinksOnScreen.length ? ` / 共 ${data.total_edges}` : ""}` : scopeName}
        {failed && <span role="alert"> · 浏览器未允许全屏</span>}
      </footer>
    </Card>
  );
}
