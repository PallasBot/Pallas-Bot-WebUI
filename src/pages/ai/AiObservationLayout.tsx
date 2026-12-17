import { useCallback, useState } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { Bell, LayoutDashboard, ScrollText } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  aiObservationMeta,
  aiObservationSectionPath,
  aiObservationSectionFromPath,
  type AiObservationSectionId,
} from "@/config/aiObservationSections";
import { AiObservationChromeProvider } from "@/components/ai/AiObservationChromeContext";
import { AiObservationScopeProvider } from "@/components/ai/AiObservationScopeContext";
import AiObservationChromeTools, { AiObservationPageActions } from "@/components/ai/AiObservationChromeTools";
import { canonicalSessionSearch } from "@/config/aiWorkspaceNav";
import { useAiWorkspaceLink } from "@/components/ai/AiWorkspaceNavigation";
import PageMasthead from "@/components/PageMasthead";
import { prefetchRouteChunk } from "@/utils/prefetchRoute";

const RUNTIME_VIEWS = [
  { id: "overview", label: "运行概览", icon: LayoutDashboard },
  { id: "tasks", label: "AI 提醒", icon: Bell },
  { id: "logs", label: "运行日志", icon: ScrollText },
] as const;

const SECTION_REFRESH_KEYS: Record<AiObservationSectionId, string[][]> = {
  overview: [["llm-runtime-overview"], ["llm-task-stats"], ["llm-history-stats"]],
  statistics: [["llm-runtime-overview"], ["llm-task-stats"], ["llm-history-stats"]],
  session: [],
  tasks: [["agent-tasks"], ["agent-platform-overview"]],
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

  return (
    <AiObservationScopeProvider>
      <AiObservationChromeProvider>
        <div data-ui-zone="ai-observe" className="console-hub-page w-full page-viewport">
          <PageMasthead
            title={section === "tasks" ? "AI 提醒" : section === "logs" ? "运行日志" : meta.label}
            description={meta.lead}
            responsiveActions
            actions={<AiObservationPageActions onRefresh={() => void onRefresh()} refreshing={refreshing} />}
          />
          {RUNTIME_VIEWS.some(({ id }) => id === section) ? (
            <nav aria-label="运行分区" className="seg-tabs--routes ai-runtime-nav inline-flex w-fit max-w-full self-start flex-wrap">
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
            </nav>
          ) : null}
          <AiObservationChromeTools
            className={`ai-observation-layout__tools ai-observation-layout__tools--${section}`}
            section={section}
          />
          <div className="page-viewport__body"><Outlet /></div>
        </div>
      </AiObservationChromeProvider>
    </AiObservationScopeProvider>
  );
}
