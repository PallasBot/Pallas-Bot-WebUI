import { useCallback, useState } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { LayoutDashboard, ListTodo, ScrollText } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  aiObservationMeta,
  aiObservationSectionPath,
  aiObservationSectionFromPath,
  type AiObservationSectionId,
} from "@/config/aiObservationSections";
import { AiObservationChromeProvider } from "@/components/ai/AiObservationChromeContext";
import { AiObservationScopeProvider } from "@/components/ai/AiObservationScopeContext";
import AiObservationChromeTools, { AiObservationPageActions, AiObservationRefresh } from "@/components/ai/AiObservationChromeTools";
import { canonicalSessionSearch } from "@/config/aiWorkspaceNav";
import { useAiWorkspaceLink } from "@/components/ai/AiWorkspaceNavigation";
import PageMasthead from "@/components/PageMasthead";
import { prefetchRouteChunk } from "@/utils/prefetchRoute";
import AiTaskTabs from "./AiTaskTabs";

const RUNTIME_VIEWS = [
  { id: "overview", label: "运行概览", icon: LayoutDashboard },
  { id: "logs", label: "运行日志", icon: ScrollText },
] as const;

const SECTION_REFRESH_KEYS: Record<AiObservationSectionId, string[][]> = {
  overview: [["llm-task-stats"]],
  statistics: [["llm-task-stats"]],
  session: [],
  tasks: [["agent-tasks"], ["media-tasks"], ["chat-turns"], ["chat-turn"], ["task-body-settings"]],
  logs: [["ai-extension-logs"]],
};

/**
 * AI 观测壳：页面导航与当前页筛选分开。
 * 标题承接页面动作，分区和筛选在独立工具条。
 */
export default function AiObservationLayout() {
  const location = useLocation();
  const workspaceLink = useAiWorkspaceLink();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  const section = aiObservationSectionFromPath(location.pathname) ?? "statistics";
  const meta = aiObservationMeta(section);
  const isRuntime = RUNTIME_VIEWS.some(({ id }) => id === section);
  const isTasks = section === "tasks";
  const scopeInHeader = isTasks || section === "logs";

  const onRefresh = useCallback(async () => {
    const keys = SECTION_REFRESH_KEYS[section] || [];
    setRefreshing(true);
    try {
      await Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
    } finally {
      setRefreshing(false);
    }
  }, [qc, section]);

  if (section === "session") {
    const search = canonicalSessionSearch(location.search);
    if (search !== location.search) {
      return <Navigate to={location.pathname + search + location.hash} state={location.state} replace />;
    }
    return (
      <AiObservationScopeProvider>
        <AiObservationChromeProvider>
          <div data-ui-zone="ai-observe" className="console-hub-page w-full">
            <Outlet />
          </div>
        </AiObservationChromeProvider>
      </AiObservationScopeProvider>
    );
  }

  const filters = !scopeInHeader ? (
    <AiObservationChromeTools
      className={`ai-observation-layout__tools ai-observation-layout__tools--${section}`}
      section={section}
    />
  ) : null;

  return (
    <AiObservationScopeProvider>
      <AiObservationChromeProvider>
        <div data-ui-zone="ai-observe" className="console-hub-page w-full page-viewport">
          <PageMasthead
            showNavIcon={section !== "tasks" && section !== "logs"}
            title={section === "tasks" ? <><ListTodo className="panel__title-ico size-[1.15em] shrink-0 opacity-80" aria-hidden />任务</> : section === "logs" ? <><ScrollText className="panel__title-ico size-[1.15em] shrink-0 opacity-80" aria-hidden />运行日志</> : meta.label}
            description={meta.lead}
            className={isRuntime || isTasks ? "ai-runtime-masthead" : undefined}
            responsiveActions={!isRuntime && !isTasks}
            actions={scopeInHeader ? (
              <AiObservationChromeTools inline className={`ai-observation-layout__tools--${section} flex min-w-0 flex-wrap items-center gap-2`} section={section} />
            ) : <AiObservationPageActions onRefresh={onRefresh} refreshing={refreshing} showRefresh={!isRuntime} />}
          />
          {isRuntime || isTasks ? (
            <div className="console-control-row flex min-w-0 flex-wrap items-center gap-2">
              {isTasks ? <AiTaskTabs /> : <nav aria-label="运行分区" className="seg-tabs--routes seg-tabs__list--full-narrow ai-runtime-nav inline-flex min-w-0 w-fit max-w-full self-start flex-wrap max-[560px]:flex-1">
                {RUNTIME_VIEWS.map(({ id, label, icon: Icon }) => (
                  <Link key={id} to={workspaceLink(aiObservationSectionPath(id))}
                    aria-current={id === section ? "page" : undefined}
                    onMouseEnter={() => { if (id !== section) prefetchRouteChunk(aiObservationSectionPath(id)); }}
                    onFocus={() => { if (id !== section) prefetchRouteChunk(aiObservationSectionPath(id)); }}
                    onTouchStart={() => { if (id !== section) prefetchRouteChunk(aiObservationSectionPath(id)); }}
                    className="console-route-link inline-flex items-center px-3 text-sm font-medium">
                    <Icon className="size-4 shrink-0 max-[360px]:hidden" aria-hidden />
                    {label}
                  </Link>
                ))}
              </nav>}
              <AiObservationRefresh onRefresh={onRefresh} refreshing={refreshing} showLabel />
            </div>
          ) : null}
          {section !== "overview" && filters}
          <div className="page-viewport__body">
            {section === "overview" && filters}
            <Outlet />
          </div>
        </div>
      </AiObservationChromeProvider>
    </AiObservationScopeProvider>
  );
}
