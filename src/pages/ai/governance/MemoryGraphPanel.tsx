import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchMemoryGraph } from "@/api/memoryGraphApi";
import MemoryForceGraph from "@/components/ai/MemoryForceGraph";
import StateBlock from "@/components/StateBlock";
import { Card, CardContent, CardHeader, CardDescription, CardTitle } from "@/components/ui/card";

/** Mounted only when inspecting the graph; query scope belongs to this panel. */
export default function MemoryGraphPanel({ bot, group, scopeName, graphScopeName }: {
  bot: number;
  group: number | null;
  scopeName: string;
  graphScopeName: string;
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
              <CardTitle className="text-base">图谱视图</CardTitle>
              <CardDescription>
                {graphQ.data
                  ? `${graphScopeName} · ${graphQ.data.nodes.length} 个节点 · ${graphLinksOnScreen.length} 条连线`
                  : scopeName}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <StateBlock loading={graphQ.isLoading} error={graphQ.error}>
                <MemoryForceGraph
                  nodes={graphQ.data?.nodes ?? []}
                  edges={graphLinksOnScreen}
                />
              </StateBlock>
            </CardContent>
          </Card>
  );
}
