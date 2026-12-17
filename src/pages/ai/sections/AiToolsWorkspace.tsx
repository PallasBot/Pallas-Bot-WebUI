import { useCallback, useEffect, useState } from "react";
import { ListChecks, Search, Server, Shield } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import type { LlmToolCatalogData } from "@/api/console";
import LlmToolsTable, { IntentPreviewBox } from "@/components/ai/LlmToolsTable";
import McpServersCard from "@/components/ai/McpServersCard";
import StateBlock from "@/components/StateBlock";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AiSearchSettings from "@/pages/ai/sections/AiSearchSettings";
import LlmPanelSettings from "@/pages/ai/sections/LlmPanelSettings";

const SECTIONS = [
  { key: "catalog", label: "工具目录", icon: ListChecks },
  { key: "policy", label: "调用规则", icon: Shield },
  { key: "mcp", label: "MCP 服务器", icon: Server },
  { key: "search", label: "联网搜索", icon: Search },
] as const;

type SectionKey = (typeof SECTIONS)[number]["key"];

function isSectionKey(value: string | null): value is SectionKey {
  return SECTIONS.some((section) => section.key === value);
}

export default function AiToolsWorkspace({ data, loading, error }: {
  data?: LlmToolCatalogData;
  loading: boolean;
  error: unknown;
}) {
  const [params] = useSearchParams();
  const requested = params.get("tab") ?? params.get("panel");
  const initialTab: SectionKey = isSectionKey(requested) ? requested : "catalog";
  const [tab, setTab] = useState<SectionKey>(initialTab);
  const [hasOpenedMcp, setHasOpenedMcp] = useState(initialTab === "mcp");
  const [policyDirty, setPolicyDirty] = useState(false);
  const onPolicySaveState = useCallback<AiConfigSaveStateHandler>((state) => setPolicyDirty(Boolean(state?.dirty || state?.saving)), []);
  const [visitedSearch, setVisitedSearch] = useState(initialTab === "search");
  const policy = data?.policy;

  useEffect(() => {
    if (!isSectionKey(requested)) return;
    setTab(requested);
    if (requested === "mcp") setHasOpenedMcp(true);
    if (requested === "search") setVisitedSearch(true);
  }, [requested]);

  return (
    <Tabs value={tab} onValueChange={(next) => {
      const key = next as SectionKey;
      setTab(key);
      if (key === "mcp") setHasOpenedMcp(true);
      if (key === "search") setVisitedSearch(true);
    }} className="min-w-0 space-y-3">
      <TabsList aria-label="工具与联网分区" className="seg-tabs--accent seg-tabs--inset ui-tabs-list--compact seg-tabs__list--full-narrow">
        {SECTIONS.map(({ key, label, icon: Icon }) => (
          <TabsTrigger key={key} value={key} className="gap-1.5 max-[560px]:text-xs max-[560px]:px-1">
            <Icon className="hidden size-4 min-[561px]:block" aria-hidden /><span className="seg-tabs__label">{label}</span>
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="catalog">
        <StateBlock loading={loading} error={error} empty={!data?.items?.length} emptyText="暂无已注册的工具">
          <LlmToolsTable items={data?.items ?? []} />
        </StateBlock>
      </TabsContent>
      <TabsContent value="mcp" forceMount hidden={tab !== "mcp"} className="data-[state=inactive]:hidden">
        {hasOpenedMcp && <McpServersCard policy={policy} />}
      </TabsContent>
      <TabsContent value="policy" forceMount hidden={tab !== "policy"} className="space-y-3 data-[state=inactive]:hidden">
        {(tab === "policy" || policyDirty) && <>
        <LlmPanelSettings panelId="tools" icon={Shield} savedMessage="工具策略已保存" onSaveState={onPolicySaveState} />
        <p className="text-xs text-muted-foreground">
          全局规则仍受群聊和身份权限限制；单个工具的设置独立生效
        </p>
        <IntentPreviewBox />
        </>}
      </TabsContent>
      <TabsContent
        value="search"
        forceMount
        hidden={tab !== "search"}
        className="data-[state=inactive]:hidden"
      >
        {visitedSearch && <AiSearchSettings />}
      </TabsContent>
    </Tabs>
  );
}
