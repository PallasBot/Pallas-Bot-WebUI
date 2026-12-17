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
  History,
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
import AiConfigCard from "@/components/ai/AiConfigCard";
import { AiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import CommonConfigForm from "@/components/CommonConfigForm";
import KnowledgeSourcesTable from "@/components/ai/KnowledgeSourcesTable";
import PageMasthead from "@/components/PageMasthead";
import SegTabs from "@/components/SegTabs";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
import "./AiConfigPage.css";

const SECTION_ITEMS = [
  { id: "models", label: "模型", icon: Server, path: "/ai/config/provider" },
  { id: "dialogue", label: "对话", icon: MessagesSquare, path: "/ai/config/dialogue" },
  { id: "persona", label: "人格", icon: UserRound, path: "/ai/config/persona" },
  { id: "session", label: "会话", icon: History, path: "/ai/config/session" },
  { id: "memory", label: "记忆", icon: Brain, path: "/ai/config/memory" },
  { id: "tools", label: "工具", icon: Wrench, path: "/ai/config/tools" },
  { id: "knowledge", label: "知识库", icon: BookOpen, path: "/ai/config/knowledge" },
  { id: "sticker", label: "表情", icon: Smile, path: "/ai/config/sticker" },
  { id: "budget", label: "限额", icon: Gauge, path: "/ai/config/budget" },
  { id: "advanced", label: "高级", icon: Settings2, path: "/ai/config/advanced" },
];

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
      <div className="console-hub-page ai-config-form-page">
        <PageMasthead
          showNavIcon={false}
          title={<><Bot className="size-[1.15em] shrink-0" aria-hidden />AI 配置</>}
          responsiveActions
          actions={
            <>
              <label className="inline-flex items-center gap-2 whitespace-nowrap text-sm">
                AI 服务
                <Switch
                  checked={aiEnabled}
                  disabled={toggleChat.isPending || !chatField}
                  aria-label="启用 AI 功能"
                  onCheckedChange={(checked) => toggleChat.mutate(checked)}
                />
              </label>
              <AiConfigHeaderActions refresh={refresh} />
            </>
          }
        />
        <div className="min-w-0 space-y-4">
          {chatField && !aiEnabled && (
            <p className="text-sm text-muted-foreground">AI 服务已关闭，仍可编辑配置，开启后生效。</p>
          )}
          <div className="ai-config-nav">
            <nav aria-label="AI 配置分区" className="seg-tabs--routes inline-flex w-fit">
              {SECTION_ITEMS.map(({ id, label, icon: Icon, path }) => (
                <Link key={id} to={workspaceLink(path)} aria-current={activeId === id ? "page" : undefined}
                  className="console-route-link inline-flex items-center gap-1.5 px-2.5 text-sm font-medium">
                  <Icon className="size-4 shrink-0" aria-hidden />
                  {label}
                </Link>
              ))}
            </nav>
            <Select
              value={activeId}
              onValueChange={(value) => {
                const item = SECTION_ITEMS.find(({ id }) => id === value);
                if (item) navigate(workspaceLink(item.path));
              }}
            >
              <SelectTrigger aria-label="AI 配置分区">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SECTION_ITEMS.map(({ id, label }) => <SelectItem key={id} value={id}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <ConfigSectionBody activeId={activeId} />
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

function ModelsConfigSection() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const panel = aiProviderPanel(params);
  const slots = useAiConfigChromeSlots();
  return (
    <>
      <div className="ai-model-toolbar mb-4 flex flex-wrap items-center justify-between gap-2">
        <SegTabs
          ariaLabel="模型配置分区"
          size="toolbar"
          tone="inset"
          className="min-w-0 max-w-full"
          listClassName="flex-wrap"
          value={panel}
          options={PROVIDER_PANELS.map(({ id, label, icon: Icon }) => ({
            value: id, label, icon: <Icon className="size-4 max-[360px]:hidden" aria-hidden />,
          }))}
          onValueChange={(value) => {
            const item = PROVIDER_PANELS.find(({ id }) => id === value);
            if (item) navigate(item.path);
          }}
        />
        {slots.middle ? <div className="flex flex-wrap items-center gap-2">{slots.middle}</div> : null}
      </div>
      <AiConfigProviderSection />
    </>
  );
}

function ConfigSectionBody({ activeId }: { activeId: string }) {
  if (activeId === "models") {
    return <ModelsConfigSection />;
  }
  if (activeId === "dialogue") {
    return <CommonConfigForm sectionId="llm" mode="form" savedMessage="对话配置已保存" inlineSave />;
  }
  if (activeId === "persona") {
    return <AiConfigPersonaSection />;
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
    return <ToolsConfigSection />;
  }
  if (activeId === "knowledge") {
    return (
      <div className="space-y-4">
        <AiConfigCard icon={BookOpen} title="方舟知识库" description="配置资料查询与自动同步。">
          <CommonConfigForm sectionId="arknights_kb" savedMessage="方舟知识库配置已保存" inlineSave />
        </AiConfigCard>
        <AiConfigCard icon={Database} title="语料源" description="当前已登记、可供接话选用的语料来源。">
          <KnowledgeSourcesPanel />
        </AiConfigCard>
      </div>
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
  return <LlmPanelSettings panelId={activeId} icon={SlidersHorizontal} savedMessage="配置已保存" />;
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
