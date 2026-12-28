import { useNavigate, useSearchParams } from "react-router-dom";
import { ListChecks, Server } from "lucide-react";
import { useAiConfigChromeSlots } from "@/components/ai/AiConfigChromeContext";
import SegTabs from "@/components/SegTabs";
import { aiProviderPanel } from "@/config/aiWorkspaceNav";
import AiConfigProviderSection from "./AiConfigProviderSection";

const PROVIDER_PANELS = [
  { id: "upstream", label: "模型与服务商", icon: Server, path: "/ai/config/provider" },
  { id: "tasks", label: "任务编排", icon: ListChecks, path: "/ai/config/provider?panel=tasks" },
] as const;

export default function ModelsConfigSection() {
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
