import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  ListChecks,
  Server,
  Save,
} from "lucide-react";
import {
  fetchCommonConfig,
  putCommonConfig,
  type PluginConfigField,
} from "@/api/console";
import { AiConfigChromeProvider, useAiConfigChromeSlots } from "@/components/ai/AiConfigChromeContext";
import PageMasthead from "@/components/PageMasthead";
import SegTabs from "@/components/SegTabs";
import AiSectionNav from "@/components/ai/AiSectionNav";
import { AiConfigPageActions } from "@/components/ai/AiConfigChromeTools";
import { Button } from "@/components/ui/button";
import type { AiConfigSaveState } from "@/components/ai/aiConfigSaveState";
import { Switch } from "@/components/ui/switch";
import ConfigSectionBody from "@/pages/ai/sections/ConfigSectionBody";
import AiConfigProviderSection from "@/pages/ai/sections/AiConfigProviderSection";
import { AI_TOOL_PANELS, aiToolPanel } from "@/config/aiToolPanels";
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
  const navigate = useNavigate();
  const workspaceLink = useAiWorkspaceLink();
  const queryClient = useQueryClient();
  const rawKey = String(rawSection || "").trim().toLowerCase();
  const activeId = resolveConfigSection(rawSection, location.search);
  const saveScope = `${activeId}:${location.search}`;
  const [registeredSave, setRegisteredSave] = useState<{ scope: string; state: AiConfigSaveState } | null>(null);
  const onSaveState = useCallback((state: AiConfigSaveState | null) => {
    setRegisteredSave(previous => state ? { scope: saveScope, state } : previous?.scope === saveScope ? null : previous);
  }, [saveScope]);
  const currentSave = registeredSave?.scope === saveScope ? registeredSave.state : null;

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
    const field = new URLSearchParams(location.search).get("field");
    if (!location.hash && !field) return;
    let rawHash: string;
    try { rawHash = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    const scroll = () => {
      const fieldNode = field ? Array.from(document.querySelectorAll<HTMLElement>("[data-config-field]")).find(node => node.dataset.configField === field) : null;
      const details = fieldNode?.closest("details");
      if (details) details.open = true;
      const target = fieldNode ?? document.getElementById(rawHash) ?? document.getElementById(`llm-group-${rawHash}`);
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
  }, [activeId, location.hash, location.search, llmQ.data]);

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
        <div className="ai-config-nav-row console-control-row flex min-w-0 flex-wrap items-start gap-2">
        <AiSectionNav ariaLabel="AI 配置分区" activeId={activeId} className="ai-config-nav min-w-0 flex-1"
          items={AI_CONFIG_ROUTE_ITEMS.map(({ id, label, icon, path }) => ({ id, label, icon, to: workspaceLink(path) }))}
          splitItem={{
            id: "tools", label: "工具分区",
            value: aiToolPanel(activeId === "tools" ? new URLSearchParams(location.search).get("tab") ?? new URLSearchParams(location.search).get("panel") : null),
            options: AI_TOOL_PANELS.map(({ key, label, icon: Icon }) => ({ value: key, label, icon: <Icon className="size-4 shrink-0" aria-hidden /> })),
            primaryHref: workspaceLink("/ai/config/tools?panel=catalog"),
            onValueChange: panel => navigate(workspaceLink(`/ai/config/tools?panel=${aiToolPanel(panel)}`)),
          }}
        />
        {currentSave ? <Button className="ml-auto shrink-0" icon={Save} iconMotion="scale" iconBusy={currentSave.saving}
          disabled={!currentSave.dirty || currentSave.saving} onClick={currentSave.save}>
          {currentSave.saving ? "保存中…" : currentSave.label ?? "保存"}
        </Button> : null}
        </div>
        <div className={activeId === "models" ? "page-viewport-chain min-w-0" : "page-viewport__body min-w-0 space-y-4"}>
          {aiEnabled === false && (
            <p className="text-sm text-muted-foreground">AI 服务已关闭，仍可编辑配置，开启后生效</p>
          )}
          <ConfigSectionBody key={activeId} activeId={activeId} onSaveState={onSaveState} models={<ModelsConfigSection />} />
        </div>
      </div>
    </AiConfigChromeProvider>
  );
}

const PROVIDER_PANELS = [
  { id: "upstream", label: "模型与服务商", icon: Server, path: "/ai/config/provider" },
  { id: "tasks", label: "任务编排", icon: ListChecks, path: "/ai/config/provider?panel=tasks" },
] as const;

function ModelsConfigSection() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const panel = aiProviderPanel(params);
  const slots = useAiConfigChromeSlots();
  return (
    <>
      <div className="ai-model-toolbar console-control-row console-control-row--compact mb-4 flex flex-wrap items-center justify-between gap-2">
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
        {slots.middle ? <div className="ml-auto flex flex-wrap items-center justify-end gap-2">{slots.middle}</div> : null}
      </div>
      <div className="page-viewport__body"><AiConfigProviderSection /></div>
    </>
  );
}
