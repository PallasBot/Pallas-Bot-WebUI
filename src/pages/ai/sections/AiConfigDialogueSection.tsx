import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import {
  BookOpen, Brain, ClipboardList, FileCode2, Gauge, Library, MessagesSquare, Search, Wrench, type LucideIcon,
} from "lucide-react";
import { fetchConversationKernelKnowledgeSources, fetchLlmToolsCatalog } from "@/api/console";
import type { AiConfigSaveState } from "@/components/ai/aiConfigSaveState";
import CommonConfigForm from "@/components/CommonConfigForm";
import { useRegisterAiConfigChrome } from "@/components/ai/AiConfigChromeContext";
import AiConfigSectionCard from "@/components/ai/AiConfigSectionCard";
import AiSectionHeader from "@/components/ai/AiSectionHeader";
import { preserveShellMainScroll } from "@/utils/preserveShellScroll";
import SegTabs from "@/components/SegTabs";
import KnowledgeSourcesTable from "@/components/ai/KnowledgeSourcesTable";
import LlmToolsTable from "@/components/ai/LlmToolsTable";
import McpServersCard from "@/components/ai/McpServersCard";
import StateBlock from "@/components/StateBlock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  LLM_BUDGET_DETAIL_KEYS,
  LLM_MEMORY_DETAIL_KEYS,
  LLM_SESSION_DETAIL_KEYS,
  LLM_WEB_SEARCH_KEYS,
} from "@/config/configFieldLabels";
import AiLlmFieldPanel from "@/pages/ai/sections/AiLlmFieldPanel";
import AiEmbeddingStatusCard from "@/pages/ai/sections/AiEmbeddingStatusCard";
import { aiConfigSectionPath, aiDialoguePanelFromSearch, type AiDialoguePanel } from "@/config/aiConfigSections";

type ContentPanel = Exclude<AiDialoguePanel, "raw">;
type EditMode = "form" | "raw";

const SELECT_OPTIONS: Array<{ value: ContentPanel; label: string; icon: LucideIcon; lead: string }> = [
  {
    value: "form",
    label: "策略",
    icon: ClipboardList,
    lead: "总开关、发言触发、过滤与限流。",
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
  {
    value: "budget",
    label: "上下文长度",
    icon: Gauge,
    lead: "单次对话最多注入多少字的记忆、旁听与说明，防止撑爆模型。",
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

const SEARCH_SERVICE_GROUPS = [
  { id: "keenable", title: "Keenable", description: "配置后优先尝试。", fields: ["keenable_api_key"] },
  { id: "deepseek", title: "DeepSeek Search API", description: "Keenable 不可用时的下一项。", fields: ["deepseek_search_api_key"] },
  { id: "tavily", title: "Tavily 或兼容接口", description: "使用自定义接口时，需同时填写地址和密钥。", fields: ["web_search_api_url", "tavily_api_key"] },
] as const;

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

  const chromeMiddle = useMemo(() => contentPanel === "form" ? (
    <SegTabs
      size="toolbar"
      ariaLabel="策略编辑模式"
      value={editMode}
      onValueChange={(v) => setPanel(v === "raw" ? "raw" : "form")}
      options={MODE_OPTIONS}
    />
  ) : null, [contentPanel, editMode]);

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
            : contentPanel === "budget"
              ? "保存上下文设置"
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

  useRegisterAiConfigChrome({ middle: chromeMiddle, trailing: chromeTrailing });

  const panelMeta =
    contentPanel === "form"
      ? editMode === "raw"
        ? { label: "原始 TOML", icon: FileCode2, lead: "直接编辑 llm 段 TOML。" }
        : SELECT_OPTIONS[0]
      : SELECT_OPTIONS.find((p) => p.value === contentPanel) || SELECT_OPTIONS[0];

  // AiLlmFieldPanel 已有图标段头，外层不重复。
  const fieldPanelIds = new Set<ContentPanel>(["session", "memory", "budget", "search"]);
  const showCardHeader = !fieldPanelIds.has(contentPanel);

  return (
    <AiConfigSectionCard contentClassName={showCardHeader ? "space-y-4" : undefined}>
      {showCardHeader ? (
        <AiSectionHeader icon={panelMeta.icon} title={panelMeta.label} lead={panelMeta.lead} />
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
        <AiLlmFieldPanel
          icon={MessagesSquare}
          title="会话"
          lead="多轮上下文、过期与摘要。关闭后每句独立。"
          masterKey="llm_session_enabled"
          masterLabel="启用会话"
          disabledHint="会话已关；开启后可调窗口、TTL 与摘要。"
          detailKeys={LLM_SESSION_DETAIL_KEYS}
          savedMessage="会话配置已保存"
          showApplicationFeedback
          inlineSave={false}
          navigationPanel="session"
          onSaveState={onSaveState}
        />
      ) : null}
      {contentPanel === "memory" ? (
        <div className="space-y-4">
          <AiEmbeddingStatusCard />
          <AiLlmFieldPanel
            icon={Brain}
            title="记忆"
            lead="群记忆检索、向量与自动沉淀。关闭后不注入记忆。"
            masterKey="llm_memory_rag_enabled"
            masterLabel="启用记忆"
            disabledHint="记忆已关；开启后可调检索与沉淀参数。"
            detailKeys={LLM_MEMORY_DETAIL_KEYS}
            savedMessage="记忆配置已保存"
            showApplicationFeedback
            inlineSave={false}
            navigationPanel="memory"
            onSaveState={onSaveState}
          />
        </div>
      ) : null}
      {contentPanel === "budget" ? (
        <AiLlmFieldPanel
          icon={Gauge}
          title="上下文长度"
          lead="单次 LLM 对话可注入的字符上限。0 表示不限制。"
          detailKeys={LLM_BUDGET_DETAIL_KEYS}
          savedMessage="上下文长度已保存"
          inlineSave={false}
          navigationPanel="budget"
          onSaveState={onSaveState}
        />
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
            className="space-y-3 rounded-pallas-lg border border-pallas-border bg-pallas-muted/20 px-3.5 py-3 lg:col-start-2 lg:row-start-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">群聊工具权限</h3>
              <Badge variant={toolsEnabled === true ? "success" : "outline"}>
                {toolsEnabled === true ? "已开启" : toolsEnabled === false ? "已关闭" : "状态未知"}
              </Badge>
            </div>
            <p className="text-xs leading-5 text-muted-foreground">
              群聊要能使用搜索，需先在
              <Link className="mx-0.5 underline underline-offset-2" to={aiConfigSectionPath("dialogue", "form")}>对话策略</Link>
              中允许调用工具。搜索词会发送给搜索服务。
            </p>
            <div className="space-y-1 border-t border-pallas-border pt-3">
              <h3 className="text-sm font-semibold">回退规则</h3>
              <p className="text-xs leading-5 text-muted-foreground">Bot 按编号顺序尝试已配置且受当前版本支持的服务。顺序固定；这不会修改模型自带的联网设置。</p>
            </div>
          </aside>
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            <AiLlmFieldPanel
              icon={Search}
              title="搜索服务"
              lead="按顺序配置接入服务，留空的服务不会参与回退。"
              detailKeys={LLM_WEB_SEARCH_KEYS}
              fieldGroups={SEARCH_SERVICE_GROUPS}
              savedMessage="搜索设置已保存"
              showApplicationFeedback
              inlineSave={false}
              navigationPanel="search"
              saveOnlyChanged
              onSaveState={onSaveState}
            />
          </div>
        </div>
      ) : null}
      {contentPanel === "tools" ? (
        <div className="space-y-4">
          <Link className="text-sm underline underline-offset-2" to={aiConfigSectionPath("dialogue", "search")}>配置联网搜索</Link>
          <McpServersCard policy={toolsQ.data?.policy} />
          <StateBlock
            loading={toolsQ.isLoading}
            error={toolsQ.error}
            empty={!toolsQ.data?.items?.length}
            emptyText="暂无已注册的 LLM 工具。"
          >
            <LlmToolsTable items={toolsQ.data?.items || []} policy={toolsQ.data?.policy} />
          </StateBlock>
        </div>
      ) : null}
    </AiConfigSectionCard>
  );
}
