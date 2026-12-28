import { useQuery } from "@tanstack/react-query";
import { fetchLlmToolsCatalog } from "@/api/console";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import AiToolsWorkspace from "./AiToolsWorkspace";

export default function ToolsConfigSection({ onSaveState }: { onSaveState?: AiConfigSaveStateHandler }) {
  const toolsQ = useQuery({
    queryKey: ["llm-tools-catalog"],
    queryFn: fetchLlmToolsCatalog,
  });
  return (
    <AiToolsWorkspace embeddedNav onSaveState={onSaveState} loading={toolsQ.isLoading} error={toolsQ.error} data={toolsQ.data} />
  );
}
