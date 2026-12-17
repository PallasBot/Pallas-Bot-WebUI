import { useEffect, useMemo } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  Bot,
  Brain,
  Database,
  Gauge,
  ListChecks,
  MessagesSquare,
  Server,
  SlidersHorizontal,
  Smile,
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
import AiSectionNav from "@/components/ai/AiSectionNav";
import { AiConfigPageActions } from "@/components/ai/AiConfigChromeTools";
import { Switch } from "@/components/ui/switch";
import AiToolsWorkspace from "@/pages/ai/sections/AiToolsWorkspace";
import AiChatBudgetUsage from "@/pages/ai/sections/AiChatBudgetUsage";
import AiConfigPersonaSection from "@/pages/ai/sections/AiConfigPersonaSection";
import AiConfigProviderSection from "@/pages/ai/sections/AiConfigProviderSection";
import AiEmbeddingStatusCard from "@/pages/ai/sections/AiEmbeddingStatusCard";
import LlmPanelSettings from "@/pages/ai/sections/LlmPanelSettings";
import { aiProviderPanel } from "@/config/aiWorkspaceNav";
import { AI_CONFIG_ROUTE_ITEMS, AI_CONFIG_ROUTE_REDIRECTS, resolveConfigSection } from "@/config/aiConfigSections";
import { configRefreshKeys } from "@/config/aiConfigRefresh";
import { useAiWorkspaceLink } from "@/components/ai/AiWorkspaceNavigation";
import { pushConsoleToast } from "@/utils/consoleToast";
import { scrollShellMainToElement } from "@/utils/preserveShellScroll";
import "./AiConfigPage.css";

function fieldFlag(field: PluginConfigField | undefined): boolean | undefined {
  const raw = field?.current;
  if (typeof raw === "boolean") return raw;
  const text = String(raw ?? "").trim().toLowerCase();
  if (["true", "1", "on", "yes"].includes(text)) return true;
  if (["false", "0", "off", "no"].includes(text)) return false;
  return undefined;
}

export default function AiConfigPage() {
  const { section: rawSection } = useParams();
  const location = useLocation();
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
    let rawHash: string;
    try { rawHash = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    const scroll = () => {
      const target = document.getElementById(rawHash) ?? document.getElementById(`llm-group-${rawHash}`);
      scrollShellMainToElement(target);
    };
    scroll();
    let frame = requestAnimationFrame(() => {
      scroll();
      frame = requestAnimationFrame(scroll);
    });
    const timer = window.setTimeout(scroll, 120);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [activeId, location.hash, llmQ.data]);

  const refresh = () => Promise.all(
    configRefreshKeys(activeId).map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  );

  if (rawKey === "logs") {
    return <Navigate to="/ai/logs" state={location.state} replace />;
  }
  const redirect = AI_CONFIG_ROUTE_REDIRECTS[rawKey];
  if (redirect) {
    const [target, defaultHash] = redirect.split("#", 2);
    const [pathname, search] = target.split("?", 2);
    const hash = location.hash || (defaultHash ? `#${defaultHash}` : "");
    return <Navigate to={{ pathname, search: search ? `?${search}` : "", hash }} state={location.state} replace />;
  }
  if (!activeId) {
    return <Navigate to="/ai/config/provider" replace />;
  }

  return (
    <AiConfigChromeProvider search="" setSearch={() => undefined}>
      <div className="console-hub-page ai-config-form-page page-viewport">
        <PageMasthead
          showNavIcon={false}
          title={<><Bot className="size-[1.15em] shrink-0" aria-hidden />AI 配置</>}
          responsiveActions
          actions={
            <>
              <label className="inline-flex items-center gap-2 whitespace-nowrap text-sm">
                AI 服务
                {aiEnabled === undefined ? (
                  <span className="text-muted-foreground" role="status">{llmQ.isPending ? "读取中…" : "状态未知"}</span>
                ) : <Switch
                  checked={aiEnabled}
                  disabled={toggleChat.isPending || !chatField}
                  aria-label="启用 AI 功能"
                  onCheckedChange={(checked) => toggleChat.mutate(checked)}
                />}
              </label>
              <AiConfigPageActions onRefresh={refresh} showLabel />
            </>
          }
        />
        <AiSectionNav ariaLabel="AI 配置分区" activeId={activeId} className="ai-config-nav"
          items={AI_CONFIG_ROUTE_ITEMS.map(({ id, label, icon, path }) => ({ id, label, icon, to: workspaceLink(path) }))}
        />
        <div className={activeId === "models" ? "page-viewport-chain min-w-0" : "page-viewport__body min-w-0 space-y-4"}>
          {aiEnabled === false && (
            <p className="text-sm text-muted-foreground">AI 服务已关闭，仍可编辑配置，开启后生效</p>
          )}
          <ConfigSectionBody activeId={activeId} />
        </div>
      </div>
    </AiConfigChromeProvider>
  );
}

const PROVIDER_PANELS = [
  { id: "upstream", label: "模型与提供方", icon: Server, path: "/ai/config/provider" },
  { id: "tasks", label: "任务编排", icon: ListChecks, path: "/ai/config/provider?panel=tasks" },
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
          value={panel === "tasks" ? "tasks" : "upstream"}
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
      <div className="page-viewport__body"><AiConfigProviderSection /></div>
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
        <AiConfigCard icon={BookOpen} title="方舟知识库" description="知识库资料查询与同步">
          <CommonConfigForm sectionId="arknights_kb" savedMessage="方舟知识库配置已保存" inlineSave />
        </AiConfigCard>
        <AiConfigCard icon={Database} title="语料源" description="可供接话的已登记语料">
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
            日常配置建议使用上方分区表单；这里包含未在表单中展示的内部选项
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
      emptyText="暂无已配置的语料源"
    >
      <KnowledgeSourcesTable items={sourcesQ.data?.items || []} />
    </StateBlock>
  );
}
