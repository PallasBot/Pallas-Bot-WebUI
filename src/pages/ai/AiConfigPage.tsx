import { useEffect, useMemo } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  BookOpen,
  Bot,
  Brain,
  Database,
  Gauge,
  GraduationCap,
  ListChecks,
  MessagesSquare,
  Mic,
  RefreshCw,
  Search,
  Server,
  Settings2,
  SlidersHorizontal,
  Smile,
  UserRound,
  Wrench,
} from "lucide-react";
import {
  fetchCommonConfig,
  fetchConversationKernelKnowledgeSources,
  fetchLlmToolsCatalog,
  putCommonConfig,
  type PluginConfigField,
} from "@/api/console";
import { AiConfigChromeProvider, useAiConfigChromeSlots } from "@/components/ai/AiConfigChromeContext";
import AiConfigCard from "@/components/ai/AiConfigCard";
import AiConfigSidebar, { type AiConfigNavItem } from "@/components/ai/AiConfigSidebar";
import { AiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import CommonConfigForm from "@/components/CommonConfigForm";
import KnowledgeSourcesTable from "@/components/ai/KnowledgeSourcesTable";
import PageMasthead from "@/components/PageMasthead";
import StateBlock from "@/components/StateBlock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import AiToolsWorkspace from "@/pages/ai/sections/AiToolsWorkspace";
import AiConfigPersonaSection from "@/pages/ai/sections/AiConfigPersonaSection";
import AiConfigProviderSection from "@/pages/ai/sections/AiConfigProviderSection";
import AiEmbeddingStatusCard from "@/pages/ai/sections/AiEmbeddingStatusCard";
import LlmPanelSettings from "@/pages/ai/sections/LlmPanelSettings";
import { pushConsoleToast } from "@/utils/consoleToast";
import AiChatBudgetUsage from "@/pages/ai/sections/AiChatBudgetUsage";
import { aiProviderPanel } from "@/config/aiWorkspaceNav";

const SECTION_ITEMS: readonly AiConfigNavItem[] = [
  { id: "models", label: "模型与任务", icon: Server, path: "/ai/config/provider" },
  { id: "dialogue", label: "对话策略", icon: ListChecks, path: "/ai/config/dialogue" },
  { id: "session", label: "会话与上下文", icon: MessagesSquare, path: "/ai/config/session" },
  { id: "memory", label: "记忆与向量", icon: Brain, path: "/ai/config/memory" },
  { id: "search", label: "联网搜索", icon: Search, path: "/ai/config/search" },
  { id: "tools", label: "工具与 MCP", icon: Wrench, path: "/ai/config/tools" },
  { id: "knowledge", label: "知识库与语料", icon: BookOpen, path: "/ai/config/knowledge" },
  { id: "sticker", label: "表情与标注", icon: Smile, path: "/ai/config/sticker" },
  { id: "learning", label: "学习与表达", icon: GraduationCap, path: "/ai/config/learning" },
  { id: "budget", label: "调用限额", icon: Gauge, path: "/ai/config/budget" },
  { id: "diagnostics", label: "调试与维护", icon: Activity, path: "/ai/config/diagnostics" },
  { id: "media", label: "媒体与酒后对话", icon: Mic, path: "/ai/config/media" },
  { id: "persona", label: "人格配置", icon: UserRound, path: "/ai/config/persona" },
  { id: "advanced", label: "高级设置", icon: Settings2, path: "/ai/config/advanced" },
];

const SECTION_DESCRIPTIONS: Record<string, string> = {
  models: "接入模型提供方，并为不同任务选择模型与备用线路。",
  dialogue: "控制牛牛何时接话、怎么回复，以及输出过滤与排队并发。",
  session: "设置连续对话保留多少消息、过期时间与会话摘要。",
  memory: "管理记忆检索、向量服务、自动提炼、人物关系与好感度。",
  search: "配置联网搜索服务与密钥；未配置的服务会被跳过。",
  tools: "管理工具调用开关、筛选、召回、预算与 MCP 服务器。",
  knowledge: "配置方舟知识库与查看已登记的语料来源。",
  sticker: "设置表情图跟随、视觉选图、标签标注与表情库。",
  learning: "配置表达样本标注的全局每日预算；分群开关在「学习」页维护。",
  budget: "设置智能对话每日调用次数、Token 与单次上下文字符预算。",
  diagnostics: "调试请求快照、回复效果评分与请求超时重试；高级会话诊断在「回复诊断」。",
  media: "配置酒后 RWKV 对话与附带语音；媒体服务在「媒体」页维护。",
  persona: "设置牛牛的默认人设，也可以为指定群聊单独调整。",
  advanced: "直接编辑 llm 段原始 TOML，包含未在表单中展示的内部选项。",
};

const SECTION_IDS = new Set(SECTION_ITEMS.map((item) => item.id));

function resolveConfigSection(rawSection: string | undefined, search: string): string | null {
  const raw = String(rawSection || "").trim().toLowerCase();
  const panel = new URLSearchParams(search).get("panel");
  if (raw === "logs") return null;
  if (!raw || raw === "provider" || raw === "models") return "models";
  if (raw === "dialogue") {
    if (panel === "session") return "session";
    if (panel === "memory") return "memory";
    if (panel === "search") return "search";
    if (panel === "tools") return "tools";
    if (panel === "arknights" || panel === "sources") return "knowledge";
    if (panel === "budget") return "budget";
    if (panel === "raw" || panel === "advanced") return "advanced";
    return "dialogue";
  }
  if (SECTION_IDS.has(raw)) return raw;
  return "models";
}

function fieldFlag(field: PluginConfigField | undefined): boolean {
  const raw = field?.current;
  if (typeof raw === "boolean") return raw;
  const text = String(raw ?? "").trim().toLowerCase();
  return text === "true" || text === "1" || text === "on" || text === "yes";
}

export default function AiConfigPage() {
  const { section: rawSection } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const activeId = resolveConfigSection(rawSection, location.search);

  const llmQ = useQuery({
    queryKey: ["common-config", "llm"],
    queryFn: () => fetchCommonConfig("llm"),
  });
  const fields = useMemo(
    () => Object.fromEntries((llmQ.data?.fields ?? []).map((field) => [field.name, field])),
    [llmQ.data?.fields],
  );
  const chatField = fields.llm_chat_enabled;
  const aiEnabled = fieldFlag(chatField);

  const toggleChat = useMutation({
    mutationFn: (checked: boolean) => putCommonConfig("llm", { llm_chat_enabled: checked }),
    onSuccess: async (_data, checked) => {
      pushConsoleToast(checked ? "AI 服务已开启" : "AI 服务已关闭", "ok");
      await queryClient.invalidateQueries({ queryKey: ["common-config", "llm"] });
      await queryClient.invalidateQueries({ queryKey: ["common-config-raw", "llm"] });
    },
    onError: () => pushConsoleToast("保存失败，请重试", "err"),
  });

  useEffect(() => {
    if (!location.hash) return;
    const rawHash = decodeURIComponent(location.hash.slice(1));
    const target = document.getElementById(rawHash) ?? document.getElementById(`llm-group-${rawHash}`);
    target?.scrollIntoView({ block: "start" });
  }, [activeId, location.hash, llmQ.data]);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["common-config", "llm"] });
    void queryClient.invalidateQueries({ queryKey: ["common-config-raw", "llm"] });
    void queryClient.invalidateQueries({ queryKey: ["llm-providers-config"] });
    void queryClient.invalidateQueries({ queryKey: ["llm-tools-catalog"] });
    void queryClient.invalidateQueries({ queryKey: ["llm-embedding-status"] });
    void queryClient.invalidateQueries({ queryKey: ["conversation-kernel-knowledge-sources"] });
  };

  if (rawSection === "logs") {
    return <Navigate to="/ai/logs" replace />;
  }
  if (!activeId) {
    return <Navigate to="/ai/config/provider" replace />;
  }

  return (
    <AiConfigChromeProvider search="" setSearch={() => undefined}>
      <div className="console-hub-page">
        <PageMasthead
          showNavIcon={false}
          title={<><Bot className="size-[1.15em] shrink-0" aria-hidden />AI 配置</>}
          description="配置 AI 服务的行为和能力"
          responsiveActions
          actions={<AiConfigHeaderActions refresh={refresh} />}
        />
        <div className="space-y-4">
          <section aria-label="AI 服务总开关" className="rounded-pallas-lg border bg-card p-3 sm:p-4">
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <div className={aiEnabled ? "text-primary" : "text-muted-foreground"}>
                <Brain className="size-7" strokeWidth={1.6} aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold sm:text-base">启用 AI 功能</h2>
                  <Badge variant={aiEnabled ? "default" : "secondary"} size="compact">
                    {aiEnabled ? "已开启" : "已关闭"}
                  </Badge>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {aiEnabled
                    ? "智能对话已开启。下方各分区可分别配置模型、记忆与工具能力。"
                    : "智能对话已关闭；模型、记忆与工具配置仍可提前准备，开启后生效。"}
                </p>
              </div>
              <Switch
                checked={aiEnabled}
                disabled={toggleChat.isPending || !chatField}
                aria-label="启用 AI 功能"
                onCheckedChange={(checked) => toggleChat.mutate(checked)}
              />
            </div>
          </section>

          <div className="flex min-h-[30rem] overflow-hidden rounded-pallas-lg border bg-card">
            <AiConfigSidebar
              items={SECTION_ITEMS}
              activeId={activeId}
              onSelect={(item) => navigate(item.path)}
            />
            <div className="min-w-0 flex-1 p-3 sm:p-5">
              <ConfigSectionBody activeId={activeId} />
            </div>
          </div>
        </div>
      </div>
    </AiConfigChromeProvider>
  );
}

function AiConfigHeaderActions({ refresh }: { refresh: () => void }) {
  const slots = useAiConfigChromeSlots();
  return (
    <>
      {slots.trailing}
      <Button type="button" variant="outline" size="sm" icon={RefreshCw} onClick={() => slots.onRefresh?.() ?? refresh()}>
        刷新
      </Button>
    </>
  );
}

const PROVIDER_PANELS = [
  { id: "upstream", label: "模型与提供方", path: "/ai/config/provider" },
  { id: "tasks", label: "任务编排", path: "/ai/config/provider?panel=tasks" },
  { id: "runtime", label: "Ollama 运行", path: "/ai/config/provider?panel=runtime" },
  { id: "routing", label: "Ollama 分档", path: "/ai/config/provider?panel=routing" },
] as const;

function ModelsConfigSection({ activeId }: { activeId: string }) {
  const [params] = useSearchParams();
  const panel = aiProviderPanel(params);
  const slots = useAiConfigChromeSlots();
  return (
    <>
      <SectionHeading activeId={activeId} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="模型配置分区" className="seg-tabs--routes flex flex-wrap gap-1 p-1">
          {PROVIDER_PANELS.map((item) => (
            <Link key={item.id} to={item.path} aria-current={panel === item.id ? "page" : undefined}
              className="console-route-link inline-flex min-h-8 items-center px-2.5 text-sm font-medium">
              {item.label}
            </Link>
          ))}
        </nav>
        {slots.middle ? <div className="flex flex-wrap items-center gap-2">{slots.middle}</div> : null}
      </div>
      <AiConfigProviderSection />
    </>
  );
}

function SectionHeading({ activeId }: { activeId: string }) {
  const item = SECTION_ITEMS.find((entry) => entry.id === activeId);
  const Icon = item?.icon ?? Settings2;
  return (
    <div className="mb-4">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Icon className="size-4 shrink-0 text-primary" aria-hidden />
        {activeId === "models" ? "模型与任务" : item?.label}
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        {SECTION_DESCRIPTIONS[activeId] ?? ""}
      </p>
    </div>
  );
}

function ConfigSectionBody({ activeId }: { activeId: string }) {
  if (activeId === "models") {
    return <ModelsConfigSection activeId={activeId} />;
  }
  if (activeId === "persona") {
    return <><SectionHeading activeId={activeId} /><AiConfigPersonaSection /></>;
  }
  if (activeId === "dialogue") {
    return (
      <>
        <SectionHeading activeId={activeId} />
        <CommonConfigForm sectionId="llm" mode="form" savedMessage="对话配置已保存" inlineSave />
      </>
    );
  }
  if (activeId === "advanced") {
    return (
      <>
        <SectionHeading activeId={activeId} />
        <AiConfigCard icon={Settings2} title="原始 TOML" description="直接编辑 llm 段；日常配置建议使用左侧分区表单。">
          <CommonConfigForm sectionId="llm" mode="raw" savedMessage="对话 TOML 已保存" inlineSave />
        </AiConfigCard>
      </>
    );
  }
  if (activeId === "memory") {
    return (
      <>
        <div className="space-y-4">
          <AiGovernanceScope><AiEmbeddingStatusCard /></AiGovernanceScope>
          <LlmPanelSettings panelId="memory" icon={Brain} savedMessage="记忆配置已保存" saveTarget="memory" />
        </div>
      </>
    );
  }
  if (activeId === "session") {
    return (
      <>
        <LlmPanelSettings panelId="session" icon={MessagesSquare} savedMessage="会话配置已保存" />
      </>
    );
  }
  if (activeId === "search") {
    return (
      <>
        <LlmPanelSettings panelId="search" icon={Search} savedMessage="搜索设置已保存" />
      </>
    );
  }
  if (activeId === "tools") {
    return (
      <>
        <SectionHeading activeId={activeId} />
        <ToolsConfigSection />
      </>
    );
  }
  if (activeId === "knowledge") {
    return (
      <>
        <SectionHeading activeId={activeId} />
        <div className="space-y-4">
          <AiConfigCard icon={BookOpen} title="方舟知识库" description="配置资料查询与自动同步。">
            <CommonConfigForm sectionId="arknights_kb" savedMessage="方舟知识库配置已保存" inlineSave />
          </AiConfigCard>
          <AiConfigCard icon={Database} title="语料源" description="当前已登记、可供接话选用的语料来源。">
            <KnowledgeSourcesPanel />
          </AiConfigCard>
        </div>
      </>
    );
  }
  if (activeId === "sticker") {
    return (
      <>
        <LlmPanelSettings panelId="sticker" icon={Smile} savedMessage="表情设置已保存" />
        <SectionLink to="/ai/sticker-labels" label="打开表情标注页（图库与统计）" />
      </>
    );
  }
  if (activeId === "learning") {
    return (
      <>
        <LlmPanelSettings panelId="learning" icon={GraduationCap} savedMessage="学习预算已保存" />
        <SectionLink to="/ai/learning" label="打开学习页（分群采集与注入设置）" />
      </>
    );
  }
  if (activeId === "budget") {
    return (
      <>
        <div className="mb-4"><AiChatBudgetUsage /></div>
        <LlmPanelSettings panelId="budget" icon={Gauge} savedMessage="调用限额已保存" />
      </>
    );
  }
  if (activeId === "diagnostics") {
    return (
      <>
        <LlmPanelSettings panelId="diagnostics" icon={Activity} savedMessage="调试配置已保存" />
        <SectionLink to="/ai/diagnostics" label="打开回复诊断（Prompt 组装与流水线）" />
      </>
    );
  }
  if (activeId === "media") {
    return (
      <>
        <LlmPanelSettings panelId="drink" icon={Mic} savedMessage="酒后对话设置已保存" />
        <SectionLink to="/media" label="打开媒体页（唱歌 / 语音 / 画画）" />
      </>
    );
  }
  return (
    <>
      <SectionHeading activeId={activeId} />
      <LlmPanelSettings panelId={activeId} icon={SlidersHorizontal} savedMessage="配置已保存" />
    </>
  );
}

function SectionLink({ to, label }: { to: string; label: string }) {
  return (
    <div className="mt-4 text-xs">
      <Link to={to} className="console-route-link underline underline-offset-2">{label}</Link>
    </div>
  );
}

function ToolsConfigSection() {
  const toolsQ = useQuery({
    queryKey: ["llm-tools-catalog"],
    queryFn: fetchLlmToolsCatalog,
  });
  return (
    <AiToolsWorkspace loading={toolsQ.isLoading} error={toolsQ.error} data={toolsQ.data} />
  );
}

function KnowledgeSourcesPanel() {
  const sourcesQ = useQuery({
    queryKey: ["conversation-kernel-knowledge-sources"],
    queryFn: fetchConversationKernelKnowledgeSources,
  });
  return (
    <StateBlock
      loading={sourcesQ.isLoading}
      error={sourcesQ.error}
      empty={!sourcesQ.data?.items?.length}
      emptyText="暂无已配置的语料源。"
    >
      <KnowledgeSourcesTable items={sourcesQ.data?.items || []} />
    </StateBlock>
  );
}
