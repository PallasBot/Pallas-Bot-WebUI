import { useLocation, useNavigate } from "react-router-dom";
import SegTabs from "@/components/SegTabs";
import { AI_TASK_TABS, readAiTaskTab } from "@/config/aiObservationSections";
import { shellMainScrollRoot } from "@/utils/preserveShellScroll";

export default function AiTaskTabs() {
  const { pathname, search, hash, state } = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(search);
  return (
    <SegTabs ariaLabel="任务类型" fullOnNarrow tone="accent" activationMode="manual"
      listClassName="max-[560px]:[&>[role=tab]]:px-1!"
      value={readAiTaskTab(params)} options={AI_TASK_TABS}
      onValueChange={value => {
        params.set("tab", value);
        navigate({ pathname, search: params.toString(), hash }, { replace: true, state });
        shellMainScrollRoot().scrollTop = 0;
      }}
    />
  );
}
