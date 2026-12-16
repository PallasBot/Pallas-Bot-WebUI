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
import AiToolsWorkspace from "./AiToolsWorkspace";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import {
  LLM_BUDGET_DETAIL_KEYS,
  LLM_MEMORY_DETAIL_KEYS,
  LLM_SESSION_DETAIL_KEYS,
  LLM_WEB_SEARCH_KEYS,
} from "@/config/configFieldLabels";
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
  { id: "keenable", title: "1. Keenable", description: "填入搜索密钥后优先尝试。", fields: ["keenable_api_key"] },
  { id: "deepseek", title: "2. DeepSeek Search API", description: "使用独立的搜索密钥，不是对话模型的密钥。", fields: ["deepseek_search_api_key"] },
  { id: "tavily", title: "3. Tavily 或兼容接口", description: "地址和密钥都填了才会参与回退。", fields: ["web_search_api_url", "tavily_api_key"] },
] as const;

const MEMORY_DETAIL_KEYS = LLM_MEMORY_DETAIL_KEYS.filter((key) => key !== "llm_embedding_api_backends");
const MEMORY_FIELD_GROUPS = [
  { id: "vector", title: "向量接入", description: "用意思相近的词查找记忆，不必字面完全一样。纯关键词检索不需要向量服务；远程向量目前只请求一条线路。未单独指定时可能沿用对话网关；失败时记忆检索可回到关键词，不会自动换备用线路。", fields: ["llm_embedding_provider", "llm_embedding_model", "llm_embedding_provider_id", "llm_embedding_base_url", "llm_embedding_api_key"] },
  { id: "retrieve", title: "记忆怎么查", description: "选择关键词、语义或混合检索方式，并限制带入回复的记忆条数。", fields: ["llm_vector_retrieve", "llm_memory_rag_top_k"] },
  { id: "retain", title: "记忆怎么存", description: "控制每群保留多少记忆、单条长度，以及自动沉淀与群事件摘要。", fields: ["llm_memory_max_per_group", "llm_memory_content_max_len", "llm_memory_auto_episode_enabled", "llm_memory_auto_episode_summary_enabled", "llm_memory_auto_episode_cooldown_sec", "llm_memory_auto_episode_daily_budget"] },
  { id: "auto", title: "自动提炼", description: "自动提炼 IP 知识与群友长期偏好。会额外调用模型，预算项用于控制每日费用。", fields: ["llm_memory_auto_ip_enabled", "llm_memory_auto_ip_cooldown_sec", "llm_memory_auto_ip_daily_budget", "llm_memory_auto_person_facts_enabled", "llm_memory_auto_person_facts_cooldown_sec", "llm_memory_auto_person_facts_daily_budget"] },
  { id: "graph", title: "人物与关系", description: "控制图谱抽取与检索、关系备注与好感度。自动抽取可能额外调用模型。", fields: ["llm_memory_graph_extract_enabled", "llm_memory_graph_extract_on_write", "llm_memory_graph_extract_daily_budget", "llm_memory_graph_retrieve_enabled", "llm_memory_hiergraph_max_layers", "llm_relationship_notes_enabled", "llm_relationship_affinity_enabled", "llm_relationship_affinity_ambient_enabled"] },
  { id: "lifecycle", title: "淡出与命中", description: "低重要性记忆按半衰期慢慢淡出；近期被用到的记忆临时加权。", fields: ["llm_memory_decay_half_life_days", "llm_memory_decay_min_importance", "llm_memory_hit_boost_enabled", "llm_memory_hit_boost_sec"] },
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

  useRegisterAiConfigChrome({ trailing: chromeTrailing });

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
        <AiLlmFieldPanel
          icon={MessagesSquare}
          title="会话"
          lead="设置连续对话保留多少消息、何时过期，以及是否生成摘要。"
          masterKey="llm_session_enabled"
          masterLabel="启用会话"
          disabledHint="已关闭多轮会话。启用后可设置保留条数、有效时间和摘要。"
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
          <AiGovernanceScope><AiEmbeddingStatusCard /></AiGovernanceScope>
          <AiLlmFieldPanel
            icon={Brain}
            title="记忆检索与维护"
            lead="向量检索可按意思找回记忆。自动记录和人物关系可分别开启。"
            masterKey="llm_memory_rag_enabled"
            masterLabel="回复时参考记忆"
            disabledHint="回复时不会通过这项设置检索记忆；已保存的记忆不会删除。"
            showFieldsWhenMasterOff
            detailKeys={MEMORY_DETAIL_KEYS}
            fieldGroups={MEMORY_FIELD_GROUPS}
            fieldGroupLayout="grid"
            fieldGroupHeading="section"
            gatewayGroupId="vector"
            saveOnlyChanged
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
          lead="限制一次模型对话附带的上下文字符数。填 0 表示此项不限。"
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
            <AiLlmFieldPanel
              icon={Search}
              title="搜索服务"
              lead="填写要使用的服务配置。未配置的服务会被跳过。"
              detailKeys={LLM_WEB_SEARCH_KEYS}
              fieldGroups={SEARCH_SERVICE_GROUPS}
              fieldGroupHeading="section"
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
      {contentPanel === "tools" && <AiToolsWorkspace loading={toolsQ.isLoading} error={toolsQ.error} data={toolsQ.data} />}
    </AiConfigSectionCard>
  );
}
