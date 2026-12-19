import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { fetchMemoryGraph } from "@/api/memoryGraphApi";
import MemoryForceGraph from "@/components/ai/MemoryForceGraph";
import StateBlock from "@/components/StateBlock";
import { Card, CardContent, CardHeader, CardDescription, CardTitle } from "@/components/ui/card";

/** Mounted only when inspecting the graph; query scope belongs to this panel. */
export default function MemoryGraphPanel({ bot, group, scopeName, graphScopeName, settingsHref }: {
  bot: number;
  group: number | null;
  scopeName: string;
  graphScopeName: string;
  settingsHref: string;
}) {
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
  return (
          <Card>
            <CardHeader>
              <div className="flex min-w-0 items-center justify-between gap-2">
              <CardTitle className="text-base">图谱视图</CardTitle>
              <Button asChild variant="outline" size="sm" className="shrink-0">
                <Link to={settingsHref}>图谱设置</Link>
              </Button>
              </div>
              <CardDescription>
                {graphQ.data
                  ? `${graphScopeName} · ${graphQ.data.nodes.length} 个节点${graphQ.data.total_nodes > graphQ.data.nodes.length ? ` / 共 ${graphQ.data.total_nodes}` : ""} · ${graphLinksOnScreen.length} 条连线${graphQ.data.total_edges > graphLinksOnScreen.length ? ` / 共 ${graphQ.data.total_edges}` : ""}`
                  : scopeName}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <StateBlock loading={graphQ.isLoading} error={graphQ.error}>
                <MemoryForceGraph
                  key={`${bot}:${group ?? "all"}`}
                  nodes={graphQ.data?.nodes ?? []}
                  edges={graphLinksOnScreen}
                />
              </StateBlock>
            </CardContent>
          </Card>
  );
}
