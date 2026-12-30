import { useCallback, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import PageMasthead from "@/components/PageMasthead";
import AiObservationChromeTools, { AiObservationRefresh } from "@/components/ai/AiObservationChromeTools";
import { AiObservationChromeProvider } from "@/components/ai/AiObservationChromeContext";
import { AiObservationScopeProvider } from "@/components/ai/AiObservationScopeContext";
import { readAiTaskTab } from "@/config/aiObservationSections";
import AiTaskTabs from "@/pages/ai/AiTaskTabs";
import AiTasksPage from "@/pages/ai/AiTasksPage";
import RepeaterRecordsPanel from "@/pages/repeater/RepeaterRecordsPanel";

const TASK_REFRESH_KEYS = [
  ["agent-tasks"], ["media-tasks"], ["chat-turns"], ["chat-turn"], ["task-body-settings"],
  ["repeater-metrics"], ["repeater-archive"], ["repeater-trace"], ["plugin-config", "repeater"],
] as const;

export default function TasksWorkspacePage() {
  const [params] = useSearchParams();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all(TASK_REFRESH_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    } finally {
      setRefreshing(false);
    }
  }, [queryClient]);
  const tab = readAiTaskTab(params);
  const refreshButton = <AiObservationRefresh onRefresh={refresh} refreshing={refreshing} showLabel />;
  return (
    <AiObservationScopeProvider>
      <AiObservationChromeProvider>
        <div data-ui-zone="tasks" className="console-hub-page w-full page-viewport">
          <PageMasthead
            title="任务"
            actions={<AiObservationChromeTools inline section="tasks" className="ai-observation-layout__tools--tasks flex min-w-0 flex-wrap items-center gap-2" />}
            className="ai-runtime-masthead"
            responsiveActions
          />
          <div className="console-control-row flex min-w-0 flex-wrap items-center gap-2">
            <AiTaskTabs />
            {tab === "reminders" && refreshButton}
          </div>
          <div className="page-viewport__body">
            {tab === "repeater" ? <RepeaterRecordsPanel refresh={refreshButton} /> : <AiTasksPage refresh={refreshButton} />}
          </div>
        </div>
      </AiObservationChromeProvider>
    </AiObservationScopeProvider>
  );
}
