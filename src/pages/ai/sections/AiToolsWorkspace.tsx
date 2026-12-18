import { useCallback, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { Shield } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import type { AiConfigSaveState, AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import type { LlmToolCatalogData } from "@/api/console";
import LlmToolsTable, { IntentPreviewBox } from "@/components/ai/LlmToolsTable";
import McpServersCard from "@/components/ai/McpServersCard";
import StateBlock from "@/components/StateBlock";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AiSearchSettings from "@/pages/ai/sections/AiSearchSettings";
import LlmPanelSettings from "@/pages/ai/sections/LlmPanelSettings";

import { AI_TOOL_PANELS as SECTIONS, aiToolPanel, type AiToolPanel as SectionKey } from "@/config/aiToolPanels";

export default function AiToolsWorkspace({ data, loading, error, embeddedNav = false, onSaveState }: {
  data?: LlmToolCatalogData;
  loading: boolean;
  error: unknown;
  embeddedNav?: boolean;
  onSaveState?: AiConfigSaveStateHandler;
}) {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab") ?? params.get("panel");
  const initialTab: SectionKey = aiToolPanel(requested);
  const [tab, setTab] = useState<SectionKey>(initialTab);
  const [hasOpenedMcp, setHasOpenedMcp] = useState(initialTab === "mcp");
  const [policyDirty, setPolicyDirty] = useState(false);
  const [policySave, setPolicySave] = useState<AiConfigSaveState | null>(null);
  const [searchSave, setSearchSave] = useState<AiConfigSaveState | null>(null);
  const onPolicySaveState = useCallback<AiConfigSaveStateHandler>((state) => {
    setPolicyDirty(Boolean(state?.dirty || state?.saving));
    setPolicySave(state);
  }, []);
  const visibleTab = embeddedNav ? aiToolPanel(requested) : tab;
  const activeSave = visibleTab === "policy" ? policySave : visibleTab === "search" ? searchSave : null;
  useLayoutEffect(() => { onSaveState?.(activeSave); }, [onSaveState, activeSave]);
  useLayoutEffect(() => () => onSaveState?.(null), [onSaveState]);
  const [visitedSearch, setVisitedSearch] = useState(initialTab === "search");
  const policy = data?.policy;
  const manageMcp = useCallback(() => {
    setHasOpenedMcp(true);
    if (embeddedNav) {
      // The parent navigation reads panel from the URL and preserves workspace scope.
      setParams(previous => {
        const next = new URLSearchParams(previous);
        next.delete("tab");
        next.set("panel", "mcp");
        return next;
      });
    } else {
      setTab("mcp");
    }
  }, [embeddedNav, setParams]);

  useEffect(() => {
    if (!embeddedNav && !SECTIONS.some(section => section.key === requested)) return;
    const selected = aiToolPanel(requested);
    setTab(selected);
    if (selected === "mcp") setHasOpenedMcp(true);
    if (selected === "search") setVisitedSearch(true);
  }, [requested, embeddedNav]);

  const panels = <>
      <ToolPanel embedded={embeddedNav} active={visibleTab} value="catalog" label="工具目录">
        <StateBlock loading={loading} error={error} empty={!data} emptyText="暂无已注册的工具">
          <LlmToolsTable items={data?.items ?? []} onManageMcp={manageMcp} />
        </StateBlock>
      </ToolPanel>
      <ToolPanel embedded={embeddedNav} active={visibleTab} value="mcp" label="MCP 服务器" keepMounted>
        {hasOpenedMcp && <McpServersCard policy={policy} />}
      </ToolPanel>
      <ToolPanel embedded={embeddedNav} active={visibleTab} value="policy" label="调用规则" keepMounted>
        {(visibleTab === "policy" || policyDirty) && <>
          <LlmPanelSettings panelId="tools" icon={Shield} savedMessage="工具策略已保存" onSaveState={onPolicySaveState} inlineSave={!onSaveState} />
          <p className="text-xs text-muted-foreground">全局规则仍受群聊和身份权限限制；单个工具的设置独立生效</p>
          <IntentPreviewBox />
        </>}
      </ToolPanel>
      <ToolPanel embedded={embeddedNav} active={visibleTab} value="search" label="联网搜索" keepMounted>
        {visitedSearch && <AiSearchSettings onSaveState={onSaveState ? setSearchSave : undefined} />}
      </ToolPanel>
    </>;
  if (embeddedNav) return <div className="min-w-0 space-y-3">{panels}</div>;
  return (
    <Tabs value={tab} onValueChange={(next) => {
      const key = aiToolPanel(next);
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
      {panels}
    </Tabs>
  );
}

function ToolPanel({ embedded, active, value, label, keepMounted, children }: {
  embedded: boolean;
  active: SectionKey;
  value: SectionKey;
  label: string;
  keepMounted?: boolean;
  children: ReactNode;
}) {
  const hidden = active !== value;
  if (!embedded) return <TabsContent value={value} forceMount={keepMounted ? true : undefined} hidden={keepMounted ? hidden : undefined} className="space-y-3 data-[state=inactive]:hidden">{children}</TabsContent>;
  if (hidden && !keepMounted) return null;
  return <section aria-label={label} hidden={hidden} className={hidden ? "hidden" : "space-y-3"}>{children}</section>;
}
