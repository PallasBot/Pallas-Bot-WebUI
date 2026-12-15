import { useCallback, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { ChartNoAxesCombined, ListTodo, MessageCircle, ScrollText } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AI_OBSERVATION_SECTIONS,
  aiObservationMeta,
  aiObservationSectionFromPath,
  type AiObservationSectionId,
} from "@/config/aiObservationSections";
import { AiObservationChromeProvider } from "@/components/ai/AiObservationChromeContext";
import { AiObservationScopeProvider } from "@/components/ai/AiObservationScopeContext";
import AiObservationChromeTools, { AiObservationPageActions } from "@/components/ai/AiObservationChromeTools";
import PageMasthead from "@/components/PageMasthead";

const SECTION_ICONS = { statistics: ChartNoAxesCombined, session: MessageCircle, tasks: ListTodo, logs: ScrollText };

const SECTION_REFRESH_KEYS: Record<AiObservationSectionId, string[][]> = {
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
            title="AI 观测"
            description={meta.lead}
            responsiveActions
            actions={<AiObservationPageActions onRefresh={() => void onRefresh()} refreshing={refreshing} />}
          />
          <nav aria-label="AI 观测导航" className="ai-observation-nav">
            {AI_OBSERVATION_SECTIONS.map(({ id, label, path }) => {
              const Icon = SECTION_ICONS[id];
              return (
                <NavLink key={id} className="console-route-link" to={{ pathname: path, search: location.search }}>
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span>{label}</span>
                </NavLink>
              );
            })}
          </nav>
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
