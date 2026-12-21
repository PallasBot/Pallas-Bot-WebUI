import { useSearchParams } from "react-router-dom";
import SegTabs from "@/components/SegTabs";
import { AI_TASK_TABS, readAiTaskTab } from "@/config/aiObservationSections";
import { shellMainScrollRoot } from "@/utils/preserveShellScroll";

export default function AiTaskTabs() {
  const [params, setParams] = useSearchParams();
  return (
    <SegTabs ariaLabel="任务类型" fullOnNarrow tone="accent" activationMode="manual"
      className="max-[560px]:flex-1" value={readAiTaskTab(params)} options={AI_TASK_TABS}
      onValueChange={value => {
        setParams(previous => {
          const next = new URLSearchParams(previous);
          next.set("tab", value);
          return next;
        }, { replace: true });
        shellMainScrollRoot().scrollTop = 0;
      }}
    />
  );
}
