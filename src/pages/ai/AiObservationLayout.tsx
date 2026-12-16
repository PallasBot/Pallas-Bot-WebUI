import { useCallback, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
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
import { aiWorkspaceLink } from "@/config/aiWorkspaceNav";
import PageMasthead from "@/components/PageMasthead";

const SECTION_REFRESH_KEYS: Record<AiObservationSectionId, string[][]> = {
  overview: [["llm-runtime-overview"], ["llm-task-stats"], ["llm-history-stats"]],
  statistics: [["llm-runtime-overview"], ["llm-task-stats"], ["llm-history-stats"]],
  session: [
    ["llm-history-sessions"],
    ["llm-history-session"],
    ["llm-history-stats"],
    ["llm-behavior-patterns"],
  ],
  tasks: [["agent-tasks"], ["agent-platform-overview"]],
  logs: [["ai-extension-logs"]],
};

/**
 * AI 观测壳：页面导航与当前页筛选分开。
 * 标题承接页面动作，分区和筛选在独立工具条。
 */
export default function AiObservationLayout() {
  const location = useLocation();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  const section = aiObservationSectionFromPath(location.pathname) ?? "statistics";
  const meta = aiObservationMeta(section);
  const runtimeViews = ["overview", "tasks", "logs"] as const;

  const onRefresh = useCallback(async () => {
    const keys = SECTION_REFRESH_KEYS[section] || [];
    setRefreshing(true);
    try {
      await Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
    } finally {
      setRefreshing(false);
    }
  }, [qc, section]);

  return (
    <AiObservationScopeProvider>
      <AiObservationChromeProvider>
        <div data-ui-zone="ai-observe" className="console-hub-page w-full">
          <PageMasthead
            title={section === "session" ? "会话记录" : section === "tasks" ? "异步任务" : section === "logs" ? "运行日志" : meta.label}
            description={meta.lead}
            responsiveActions
            actions={<AiObservationPageActions onRefresh={() => void onRefresh()} refreshing={refreshing} />}
          />
          {runtimeViews.some((item) => item === section) ? (
            <nav aria-label="运行分区" className="flex flex-wrap gap-1 rounded-pallas-lg border border-pallas-border bg-card p-1.5">
              {runtimeViews.map((id) => (
                <Link key={id} to={aiWorkspaceLink(aiObservationSectionPath(id), location.pathname, location.search)}
                  aria-current={id === section ? "page" : undefined}
                  className="console-route-link inline-flex min-h-9 items-center px-3 text-sm font-medium">
                  {id === "overview" ? "运行概览" : id === "tasks" ? "异步任务" : "运行日志"}
                </Link>
              ))}
            </nav>
          ) : null}
          <AiObservationChromeTools
            className={`ai-observation-layout__tools ai-observation-layout__tools--${section}`}
            section={section}
          />
          <Outlet />
        </div>
      </AiObservationChromeProvider>
    </AiObservationScopeProvider>
  );
}
