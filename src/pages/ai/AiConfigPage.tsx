import type { ComponentType } from "react";
import { useCallback, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  AI_CONFIG_SECTIONS,
  AI_CONFIG_LOGS_REDIRECT,
  aiConfigSectionPath,
  aiDialoguePanelFromSearch,
  legacyAiConfigPanel,
  normalizeAiConfigSection,
} from "@/config/aiConfigSections";
import { activeAiWorkspaceItem, aiConfigPanelNav } from "@/config/aiWorkspaceNav";
import { AiConfigChromeProvider } from "@/components/ai/AiConfigChromeContext";
import AiConfigChromeTools, { AiConfigPageActions } from "@/components/ai/AiConfigChromeTools";
import PageMasthead from "@/components/PageMasthead";
import AiConfigPersonaSection from "@/pages/ai/sections/AiConfigPersonaSection";
import AiConfigBudgetSection from "@/pages/ai/sections/AiConfigBudgetSection";
import AiConfigDialogueSection from "@/pages/ai/sections/AiConfigDialogueSection";
import AiConfigProviderSection from "@/pages/ai/sections/AiConfigProviderSection";
import AiSetupChecklist from "@/components/ai/AiSetupChecklist";

const SECTION_BODY: Record<string, ComponentType> = {
  provider: AiConfigProviderSection,
  dialogue: AiConfigDialogueSection,
  budget: AiConfigBudgetSection,
  persona: AiConfigPersonaSection,
};

/** 工具条刷新：按段 invalidate 相关 query（前缀匹配） */
const SECTION_REFRESH_KEYS: Record<string, string[][]> = {
  provider: [["llm-model-admin"]],
  persona: [["base-prompt-preview"], ["base-prompt-content"], ["prompt-preview"], ["prompt-overrides"]],
  dialogue: [
    ["common-config", "llm"],
    ["common-config-raw", "llm"],
    ["conversation-kernel-knowledge-sources"],
    ["llm-tools-catalog"],
  ],
  budget: [
    ["llm-chat-budget-usage"],
    ["common-config", "llm"],
    ["common-config-raw", "llm"],
  ],
};

export default function AiConfigPage() {
  const { section: rawSection } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const section = normalizeAiConfigSection(rawSection);
  const legacyPanel = legacyAiConfigPanel(rawSection);
  const meta = AI_CONFIG_SECTIONS.find((s) => s.id === section) || AI_CONFIG_SECTIONS[0];
  const Body = SECTION_BODY[section] ?? AiConfigProviderSection;
  const selected = activeAiWorkspaceItem(location.pathname, location.search);
  const panel = aiDialoguePanelFromSearch(location.search);
  const rawPanel = new URLSearchParams(location.search).get("panel");
  const panelNav = aiConfigPanelNav(section, location.search);
  const isSubsection = section === "dialogue" && panel !== "form" && panel !== "raw"
    || selected?.to.endsWith("?panel=tasks");

  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    const keys = SECTION_REFRESH_KEYS[section] || [];
    setRefreshing(true);
    try {
      await Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
    } finally {
      setRefreshing(false);
    }
  }, [qc, section]);

  if (!rawSection) {
    return <Navigate to={aiConfigSectionPath("provider")} replace />;
  }
  if (rawSection === "logs") {
    return <Navigate to={AI_CONFIG_LOGS_REDIRECT} replace />;
  }
  if (section === "dialogue" && rawPanel === "budget") {
    return <Navigate to={aiConfigSectionPath("budget")} replace />;
  }
  if (section === "dialogue" && rawPanel === "memory") {
    const next = new URLSearchParams({ view: "settings" });
    const current = new URLSearchParams(location.search);
    for (const key of ["bot", "group", "scene"]) {
      const value = current.get(key);
      if (value) next.set(key, value);
    }
    return <Navigate to={`/ai/memory?${next.toString()}`} replace />;
  }
  if (section === "media") {
    const params = new URLSearchParams(location.search);
    if (!params.has("panel") && legacyPanel) params.set("panel", legacyPanel);
    const search = params.toString() ? `?${params.toString()}` : "";
    return <Navigate to={{ pathname: "/media", search }} replace />;
  }
  if (section !== rawSection) {
    return <Navigate to={aiConfigSectionPath(section, legacyPanel)} replace />;
  }

  return (
    <AiConfigChromeProvider search={search} setSearch={setSearch}>
      <div className="console-hub-page">
        <PageMasthead
          title={panelNav.find((item) => item.active)?.label ?? selected?.label ?? meta.label}
          description={isSubsection ? undefined : meta.lead}
          responsiveActions
          actions={<AiConfigPageActions onRefresh={() => void onRefresh()} refreshing={refreshing} />}
        />

        {panelNav.length ? (
          <nav aria-label="配置分区" className="seg-tabs--routes flex flex-wrap gap-1 p-1.5">
            {panelNav.map((item) => (
              <Link key={item.to} to={item.to} aria-current={item.active ? "page" : undefined}
                className="console-route-link inline-flex min-h-9 items-center px-3 text-sm font-medium">
                {item.label}
              </Link>
            ))}
          </nav>
        ) : null}
        <AiConfigChromeTools
          className="ai-config-chrome-tools"
          section={section}
          hideSectionSelect
          onSectionChange={(id) => {
            setSearch("");
            void navigate(aiConfigSectionPath(id));
          }}
        />
        <AiSetupChecklist />
        <Body />
      </div>
    </AiConfigChromeProvider>
  );
}
