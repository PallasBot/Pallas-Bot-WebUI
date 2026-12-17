import { useState } from "react";
import { ArrowUpRight, ListChecks, Server, Shield } from "lucide-react";
import { Link } from "react-router-dom";
import type { LlmToolCatalogData } from "@/api/console";
import LlmToolsTable, { IntentPreviewBox } from "@/components/ai/LlmToolsTable";
import McpServersCard from "@/components/ai/McpServersCard";
import StateBlock from "@/components/StateBlock";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { aiConfigSectionPath } from "@/config/aiConfigSections";
import LlmPanelSettings from "@/pages/ai/sections/LlmPanelSettings";

const SECTIONS = [
  { key: "catalog", label: "工具目录", icon: ListChecks },
  { key: "mcp", label: "MCP 服务器", icon: Server },
  { key: "policy", label: "调用规则", icon: Shield },
] as const;
const linkStyle = "console-route-link inline-flex min-h-8 items-center gap-1 rounded-pallas-sm px-2 text-sm";

export default function AiToolsWorkspace({ data, loading, error }: {
  data?: LlmToolCatalogData;
  loading: boolean;
  error: unknown;
}) {
  const [tab, setTab] = useState("catalog");
  const [hasOpenedMcp, setHasOpenedMcp] = useState(false);
  const policy = data?.policy;
  return (
    <Tabs value={tab} onValueChange={(next) => {
      setTab(next);
      if (next === "mcp") setHasOpenedMcp(true);
    }} className="min-w-0 space-y-3">
      <TabsList aria-label="工具与 MCP 分区" className="seg-tabs--accent h-auto gap-0.5 max-[560px]:w-full">
        {SECTIONS.map(({ key, label, icon: Icon }) => (
          <TabsTrigger key={key} value={key} className="gap-1.5 max-[560px]:flex-1 max-[560px]:px-2">
            <Icon className="hidden size-4 min-[561px]:block" aria-hidden />{label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="catalog">
        <StateBlock loading={loading} error={error} empty={!data?.items?.length} emptyText="暂无已注册的工具。">
          <LlmToolsTable items={data?.items ?? []} />
        </StateBlock>
      </TabsContent>
      <TabsContent value="mcp" forceMount hidden={tab !== "mcp"} className="data-[state=inactive]:hidden">
        {hasOpenedMcp && <McpServersCard policy={policy} />}
      </TabsContent>
      <TabsContent value="policy" className="space-y-3">
        <LlmPanelSettings panelId="tools" icon={Shield} savedMessage="工具策略已保存" />
        <p className="text-xs text-muted-foreground">
          这是 Bot 的全局策略，不代表任何群、身份或工具都被授权；工具目录的单项覆盖仍独立生效。
        </p>
        <Link to={aiConfigSectionPath("dialogue", "search")} className={linkStyle}>联网搜索设置 <ArrowUpRight className="size-3.5" aria-hidden /></Link>
        <IntentPreviewBox />
      </TabsContent>
    </Tabs>
  );
}
