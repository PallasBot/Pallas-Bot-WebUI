import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import {
  BookOpen, Brain, ClipboardList, FileCode2, Library, MessagesSquare, Search, Wrench, type LucideIcon,
} from "lucide-react";
import { fetchCommonConfig, fetchConversationKernelKnowledgeSources, fetchLlmToolsCatalog } from "@/api/console";
import type { AiConfigSaveState } from "@/components/ai/aiConfigSaveState";
import CommonConfigForm from "@/components/CommonConfigForm";
import { useRegisterAiConfigChrome } from "@/components/ai/AiConfigChromeContext";
import AiConfigSectionCard from "@/components/ai/AiConfigSectionCard";
import AiSectionHeader from "@/components/ai/AiSectionHeader";
import { preserveShellMainScroll } from "@/utils/preserveShellScroll";
import SegTabs from "@/components/SegTabs";
import KnowledgeSourcesTable from "@/components/ai/KnowledgeSourcesTable";
import AiToolsWorkspace from "./AiToolsWorkspace";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import AiLlmFieldPanel from "@/pages/ai/sections/AiLlmFieldPanel";
import { AiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiEmbeddingStatusCard from "@/pages/ai/sections/AiEmbeddingStatusCard";
import { aiConfigSectionPath, aiDialoguePanelFromSearch, type AiDialoguePanel } from "@/config/aiConfigSections";

type ContentPanel = Exclude<AiDialoguePanel, "raw">;
type EditMode = "form" | "raw";

const SELECT_OPTIONS: Array<{ value: ContentPanel; label: string; icon: LucideIcon; lead: string }> = [
  {
    value: "form",
    label: "策略",
    icon: ClipboardList,
    lead: "控制牛牛何时接话、怎么回复，以及忙时如何处理消息。",
  },
  {
    value: "session",
    label: "会话",
    icon: MessagesSquare,
    lead: "能不能连续聊、记多少句、旁听群消息、过期与长聊摘要。",
  },
  {
    value: "memory",
    label: "记忆",
    icon: Brain,
    lead: "「记住：」怎么检索、每群存多少、是否自动沉淀与抽关系。",
  },
  { value: "arknights", label: "方舟知识库", icon: BookOpen, lead: "明日方舟相关知识的检索与注入。" },
  { value: "sources", label: "语料源", icon: Library, lead: "当前已登记、可供接话选用的语料来源。" },
  {
    value: "search",
    label: "联网搜索",
    icon: Search,
    lead: "配置牛牛调用的搜索服务。不影响对话模型，也不是模型自带的联网开关。",
  },
  {
    value: "tools",
    label: "工具",
    icon: Wrench,
    lead: "查看模型可以调用的工具，以及它们的权限和触发规则。",
  },
];

const MODE_OPTIONS = [
  { value: "form", label: "表单" },
  { value: "raw", label: "原始 TOML" },
];

export default function AiConfigDialogueSection() {
  const [params, setParams] = useSearchParams();
  const panel = aiDialoguePanelFromSearch(params);

  const contentPanel: ContentPanel = panel === "raw" ? "form" : panel;
  const editMode: EditMode = panel === "raw" ? "raw" : "form";
  const [saveState, setSaveState] = useState<AiConfigSaveState | null>(null);
  const onSaveState = useCallback((state: AiConfigSaveState | null) => {
    setSaveState((prev) => {
      if (state == null) return null;
      if (
        prev &&
        prev.dirty === state.dirty &&
        prev.saving === state.saving &&
        prev.save === state.save
      ) {
        return prev;
      }
      return state;
    });
  }, []);

  const setPanel = (next: AiDialoguePanel) => {
    preserveShellMainScroll(() => {
      setParams(
        (prev) => {
          const n = new URLSearchParams(prev);
          n.set("panel", next);
          return n;
        },
        { replace: true },
      );
    });
  };

  const llmUiQ = useQuery({
    queryKey: ["common-config", "llm"],
    queryFn: () => fetchCommonConfig("llm"),
  });
  const llmUi = llmUiQ.data?.llm_ui;
  const uiPanel = (id: string) => llmUi?.panels?.find((panel) => panel.id === id);
  const sessionPanel = uiPanel("session");
  const memoryPanel = uiPanel("memory");
  const searchPanel = uiPanel("search");

  const sourcesQ = useQuery({
    queryKey: ["conversation-kernel-knowledge-sources"],
    queryFn: fetchConversationKernelKnowledgeSources,
    enabled: contentPanel === "sources",
  });

  const toolsQ = useQuery({
    queryKey: ["llm-tools-catalog"],
    queryFn: fetchLlmToolsCatalog,
    enabled: contentPanel === "tools" || contentPanel === "search",
  });

  const toolsEnabled = toolsQ.data?.policy?.tools_enabled;
  const searchTool = toolsQ.data?.items?.find((item) => item.name === "web.search");
  const searchRuleBlocked = searchTool?.disabled_reason === "override_disabled"
    || searchTool?.disabled_reason === "blacklisted"
    || toolsQ.data?.policy?.blacklist?.includes("web.search");
  const searchPolicy = toolsQ.isLoading ? "正在读取" : toolsEnabled === false ? "工具已关闭"
    : searchRuleBlocked ? "搜索被调用规则禁用" : toolsEnabled === true ? "工具已开启" : "尚未确认";

  const chromeTrailing = useMemo(() => {
    if (contentPanel === "sources" || contentPanel === "tools") return null;
    const saveLabel =
      contentPanel === "form"
        ? editMode === "raw"
          ? "保存 TOML"
          : "保存对话配置"
        : contentPanel === "session"
          ? "保存会话设置"
          : contentPanel === "memory"
            ? "保存记忆设置"
            : contentPanel === "search" ? "保存搜索设置" : "保存配置";
    return (
      <Button
        type="button"
        size="sm"
        className="shrink-0"
        disabled={!saveState?.dirty || Boolean(saveState?.saving)}
        onClick={() => saveState?.save()}
      >
        {saveState?.saving ? "保存中…" : saveLabel}
      </Button>
    );
  }, [contentPanel, editMode, saveState]);

  useRegisterAiConfigChrome({ trailing: chromeTrailing });

  const panelMeta =
    contentPanel === "form"
      ? editMode === "raw"
        ? { label: "原始 TOML", icon: FileCode2, lead: "直接编辑 llm 段 TOML。" }
        : SELECT_OPTIONS[0]
      : SELECT_OPTIONS.find((p) => p.value === contentPanel) || SELECT_OPTIONS[0];

  // AiLlmFieldPanel 已有图标段头，外层不重复。
  const fieldPanelIds = new Set<ContentPanel>(["session", "memory", "search"]);
  const showCardHeader = !fieldPanelIds.has(contentPanel);

  return (
    <AiConfigSectionCard contentClassName={showCardHeader ? "space-y-4" : undefined}>
      {showCardHeader ? (
        <AiSectionHeader icon={panelMeta.icon} title={panelMeta.label} lead={panelMeta.lead}
          action={contentPanel === "form" ? (
            <SegTabs size="toolbar" tone="inset" ariaLabel="策略编辑模式" value={editMode}
              onValueChange={(v) => setPanel(v === "raw" ? "raw" : "form")} options={MODE_OPTIONS} />
          ) : undefined} />
      ) : null}
      {contentPanel === "form" ? (
        <div className={editMode === "form" ? "space-y-4" : undefined}>
          <CommonConfigForm
            sectionId="llm"
            mode={editMode}
            savedMessage={editMode === "raw" ? "对话 TOML 已保存" : "对话配置已保存"}
            inlineSave={false}
            onSaveState={onSaveState}
          />
        </div>
      ) : null}
      {contentPanel === "session" ? (
        sessionPanel ? (
          <AiLlmFieldPanel
            icon={MessagesSquare}
            title={sessionPanel.title}
            lead={sessionPanel.lead || ""}
            masterKey={sessionPanel.master_field || undefined}
            masterLabel={sessionPanel.master_label || undefined}
            disabledHint={sessionPanel.disabled_hint || undefined}
            detailKeys={sessionPanel.field_names ?? []}
            savedMessage="会话配置已保存"
            showApplicationFeedback={Boolean(sessionPanel.show_application_feedback)}
            inlineSave={false}
            navigationPanel="session"
            onSaveState={onSaveState}
          />
        ) : (
          <StateBlock loading={llmUiQ.isLoading} error={llmUiQ.error} empty emptyText="暂无可编辑字段">{null}</StateBlock>
        )
      ) : null}
      {contentPanel === "memory" ? (
        <div className="space-y-4">
          <AiGovernanceScope><AiEmbeddingStatusCard /></AiGovernanceScope>
          {memoryPanel ? (
            <AiLlmFieldPanel
              icon={Brain}
              title={memoryPanel.title}
              lead={memoryPanel.lead || ""}
              masterKey={memoryPanel.master_field || undefined}
              masterLabel={memoryPanel.master_label || undefined}
              disabledHint={memoryPanel.disabled_hint || undefined}
              showFieldsWhenMasterOff={Boolean(memoryPanel.show_fields_when_master_off)}
              detailKeys={memoryPanel.field_names ?? []}
              fieldGroups={memoryPanel.groups ?? []}
              fieldGroupLayout="grid"
              fieldGroupHeading="section"
              gatewayGroupId={memoryPanel.gateway_group_id || undefined}
              saveOnlyChanged={Boolean(memoryPanel.save_only_changed)}
              savedMessage="记忆配置已保存"
              showApplicationFeedback={Boolean(memoryPanel.show_application_feedback)}
              inlineSave={false}
              navigationPanel="memory"
              onSaveState={onSaveState}
            />
          ) : (
            <StateBlock loading={llmUiQ.isLoading} error={llmUiQ.error} empty emptyText="暂无可编辑字段">{null}</StateBlock>
          )}
        </div>
      ) : null}
      {contentPanel === "arknights" ? (
        <CommonConfigForm
          sectionId="arknights_kb"
          savedMessage="方舟知识库配置已保存"
          inlineSave={false}
          navigationPanel="arknights"
          onSaveState={onSaveState}
        />
      ) : null}
      {contentPanel === "sources" ? (
        <StateBlock
          loading={sourcesQ.isLoading}
          error={sourcesQ.error}
          empty={!sourcesQ.data?.items?.length}
          emptyText="暂无已配置的语料源。"
        >
          <KnowledgeSourcesTable items={sourcesQ.data?.items || []} />
        </StateBlock>
      ) : null}
      {contentPanel === "search" ? (
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(13rem,17rem)]">
          <aside aria-label="搜索使用条件"
            className="space-y-3 rounded-pallas-lg border border-pallas-border px-3.5 py-3 lg:col-start-2 lg:row-start-1">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold">群聊何时可以搜索</h3>
              <p className="inline-flex items-center gap-1.5 text-sm font-medium">
                <span aria-hidden="true" className={`size-1.5 rounded-full ${toolsEnabled === false || searchRuleBlocked ? "bg-destructive" : toolsEnabled === true ? "bg-emerald-500" : "bg-muted-foreground/55"}`} />
                {searchPolicy}
              </p>
              <p className="text-xs leading-5 text-muted-foreground">
                工具开启不代表每条消息都会搜索。查看
                <Link className="mx-0.5 font-medium text-foreground underline underline-offset-2" to={aiConfigSectionPath("dialogue", "tools")}>工具与 MCP</Link>
                的调用规则。搜索词会发送给外部服务。
              </p>
            </div>
            <div className="space-y-1 border-t border-pallas-border pt-3">
              <h3 className="text-sm font-semibold">搜索服务顺序</h3>
              <p className="text-xs leading-5 text-muted-foreground">按固定顺序尝试已配置的服务，失败后换下一项。这里设置的是 Bot 的搜索工具。</p>
            </div>
          </aside>
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            {searchPanel ? (
              <AiLlmFieldPanel
                icon={Search}
                title={searchPanel.title}
                lead={searchPanel.lead || ""}
                detailKeys={searchPanel.field_names ?? []}
                fieldGroups={searchPanel.groups ?? []}
                fieldGroupHeading="section"
                savedMessage="搜索设置已保存"
                showApplicationFeedback={Boolean(searchPanel.show_application_feedback)}
                inlineSave={false}
                navigationPanel="search"
                saveOnlyChanged={Boolean(searchPanel.save_only_changed)}
                onSaveState={onSaveState}
              />
            ) : (
              <StateBlock loading={llmUiQ.isLoading} error={llmUiQ.error} empty emptyText="暂无可编辑字段">{null}</StateBlock>
            )}
          </div>
        </div>
      ) : null}
      {contentPanel === "tools" && <AiToolsWorkspace loading={toolsQ.isLoading} error={toolsQ.error} data={toolsQ.data} />}
    </AiConfigSectionCard>
  );
}
