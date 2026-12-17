import { useEffect, useMemo } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  Bot,
  Brain,
  Cpu,
  Database,
  GitBranch,
  Gauge,
  ListChecks,
  MessagesSquare,
  RefreshCw,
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
import AiSectionHeader from "@/components/ai/AiSectionHeader";
import AiConfigCard from "@/components/ai/AiConfigCard";
import ConfigSectionSidebar, { type ConfigSectionNavItem } from "@/components/config/ConfigSectionSidebar";
import { AiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import CommonConfigForm from "@/components/CommonConfigForm";
import KnowledgeSourcesTable from "@/components/ai/KnowledgeSourcesTable";
import PageMasthead from "@/components/PageMasthead";
import StateBlock from "@/components/StateBlock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import AiToolsWorkspace from "@/pages/ai/sections/AiToolsWorkspace";
import AiChatBudgetUsage from "@/pages/ai/sections/AiChatBudgetUsage";
import AiConfigPersonaSection from "@/pages/ai/sections/AiConfigPersonaSection";
import AiConfigProviderSection from "@/pages/ai/sections/AiConfigProviderSection";
import AiEmbeddingStatusCard from "@/pages/ai/sections/AiEmbeddingStatusCard";
import LlmPanelSettings from "@/pages/ai/sections/LlmPanelSettings";
import { aiProviderPanel } from "@/config/aiWorkspaceNav";
import { useAiWorkspaceLink } from "@/components/ai/AiWorkspaceNavigation";
import { pushConsoleToast } from "@/utils/consoleToast";

const SECTION_ITEMS: readonly ConfigSectionNavItem[] = [
  { id: "models", label: "模型与任务", icon: Server, path: "/ai/config/provider" },
  { id: "dialogue", label: "对话策略", icon: ListChecks, path: "/ai/config/dialogue" },
  { id: "session", label: "会话与上下文", icon: MessagesSquare, path: "/ai/config/session" },
  { id: "memory", label: "记忆与向量", icon: Brain, path: "/ai/config/memory" },
  { id: "tools", label: "工具与联网", icon: Wrench, path: "/ai/config/tools" },
  { id: "knowledge", label: "知识库与语料", icon: BookOpen, path: "/ai/config/knowledge" },
  { id: "sticker", label: "表情与标注", icon: Smile, path: "/ai/config/sticker" },
  { id: "budget", label: "调用限额", icon: Gauge, path: "/ai/config/budget" },
  { id: "persona", label: "人格配置", icon: UserRound, path: "/ai/config/persona" },
  { id: "advanced", label: "高级设置", icon: Settings2, path: "/ai/config/advanced" },
];

const SECTION_DESCRIPTIONS: Record<string, string> = {
  models: "接入模型提供方，并为不同任务选择模型与备用线路。",
  dialogue: "控制牛牛何时接话、怎么回复；排队并发与格式细项收在页内「进阶设置」。",
  session: "设置连续对话保留多少消息、过期时间与会话摘要。",
  memory: "管理记忆检索、向量服务、自动提炼与人物关系；冷却、衰减等细项在「高级设置」。",
  tools: "管理工具调用、MCP 服务器与联网搜索服务。",
  knowledge: "配置方舟知识库与查看已登记的语料来源。",
  sticker: "设置表情图跟随、视觉选图、标签标注与表情库；细项调优在「高级设置」。",
  budget: "设置每日调用次数、Token、上下文长度与各功能任务预算。",
  persona: "设置牛牛的默认人设，也可以为指定群聊单独调整。",
  advanced: "集中放置调试、酒后对话与专家调优选项；也可直接编辑 llm 段原始 TOML。",
};

const SECTION_IDS = new Set(SECTION_ITEMS.map((item) => item.id));

const SECTION_REDIRECTS: Record<string, string> = {
  search: "/ai/config/tools?panel=search",
  learning: "/ai/config/budget",
  diagnostics: "/ai/config/advanced#adv-request",
  media: "/ai/config/advanced#adv-drink",
};

function resolveConfigSection(rawSection: string | undefined, search: string): string | null {
  const raw = String(rawSection || "").trim().toLowerCase();
  const panel = new URLSearchParams(search).get("panel");
  if (raw === "logs") return null;
  if (!raw || raw === "provider" || raw === "models") return "models";
  if (raw === "dialogue") {
    if (panel === "session") return "session";
    if (panel === "memory") return "memory";
    if (panel === "search" || panel === "tools") return "tools";
    if (panel === "arknights" || panel === "sources") return "knowledge";
    if (panel === "budget") return "budget";
    if (panel === "raw" || panel === "advanced") return "advanced";
    return "dialogue";
  }
  if (raw === "search") return "tools";
  if (raw === "learning") return "budget";
  if (raw === "diagnostics" || raw === "media") return "advanced";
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
  const workspaceLink = useAiWorkspaceLink();
  const queryClient = useQueryClient();
  const rawKey = String(rawSection || "").trim().toLowerCase();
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

  if (rawKey === "logs") {
    return <Navigate to="/ai/logs" replace />;
  }
  const redirect = SECTION_REDIRECTS[rawKey];
  if (redirect) {
    const [pathname, hash] = redirect.split("#", 2);
    return <Navigate to={hash ? { pathname, hash } : pathname} replace />;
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
            <ConfigSectionSidebar
              ariaLabel="AI 配置分区"
              items={SECTION_ITEMS}
              activeId={activeId}
              onSelect={(item) => navigate(workspaceLink(item.path))}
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
  { id: "upstream", label: "模型与提供方", icon: Server, path: "/ai/config/provider" },
  { id: "tasks", label: "任务编排", icon: ListChecks, path: "/ai/config/provider?panel=tasks" },
  { id: "runtime", label: "Ollama 运行", icon: Cpu, path: "/ai/config/provider?panel=runtime" },
  { id: "routing", label: "Ollama 分档", icon: GitBranch, path: "/ai/config/provider?panel=routing" },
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
          {PROVIDER_PANELS.map(({ id, path, icon: Icon, label }) => (
            <Link key={id} to={path} aria-current={panel === id ? "page" : undefined}
              className="console-route-link inline-flex items-center px-2.5 text-sm font-medium">
              <Icon className="size-4 shrink-0 max-[360px]:hidden" aria-hidden />
              {label}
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
    <AiSectionHeader
      className="mb-5"
      icon={Icon}
      title={item?.label ?? ""}
      lead={SECTION_DESCRIPTIONS[activeId] ?? ""}
    />
  );
}

function ConfigSectionBody({ activeId }: { activeId: string }) {
  if (activeId === "models") {
    return <ModelsConfigSection activeId={activeId} />;
  }
  if (activeId === "dialogue") {
    return (
      <>
        <SectionHeading activeId={activeId} />
        <CommonConfigForm sectionId="llm" mode="form" savedMessage="对话配置已保存" inlineSave />
      </>
    );
  }
  if (activeId === "persona") {
    return <><SectionHeading activeId={activeId} /><AiConfigPersonaSection /></>;
  }
  if (activeId === "session") {
    return <LlmPanelSettings panelId="session" icon={MessagesSquare} savedMessage="会话配置已保存" />;
  }
  if (activeId === "memory") {
    return (
      <div className="space-y-4">
        <AiGovernanceScope><AiEmbeddingStatusCard /></AiGovernanceScope>
        <LlmPanelSettings panelId="memory" icon={Brain} savedMessage="记忆配置已保存" saveTarget="memory" />
      </div>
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
  if (activeId === "budget") {
    return (
      <>
        <div className="mb-4"><AiChatBudgetUsage /></div>
        <LlmPanelSettings panelId="budget" icon={Gauge} savedMessage="调用限额已保存" />
        <SectionLink to="/ai/learning" label="打开学习页（分群采集与注入设置）" />
      </>
    );
  }
  if (activeId === "advanced") {
    return (
      <>
        <LlmPanelSettings panelId="advanced" icon={SlidersHorizontal} savedMessage="高级配置已保存" />
        <details className="mt-5 rounded-pallas-lg border border-pallas-border bg-card px-3 py-2 sm:px-4">
          <summary className="cursor-pointer select-none py-1 text-sm font-medium">
            原始 TOML（直接编辑 llm 段）
          </summary>
          <p className="mb-3 text-xs leading-5 text-muted-foreground">
            日常配置建议使用上方分区表单；这里包含未在表单中展示的内部选项。
          </p>
          <CommonConfigForm sectionId="llm" mode="raw" savedMessage="对话 TOML 已保存" inlineSave />
        </details>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs">
          <Link to="/ai/diagnostics" className="console-route-link underline underline-offset-2">
            打开回复诊断（Prompt 组装与流水线）
          </Link>
          <Link to="/media" className="console-route-link underline underline-offset-2">
            打开媒体页（唱歌 / 语音 / 画画）
          </Link>
        </div>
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
