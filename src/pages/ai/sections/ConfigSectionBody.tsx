import { lazy, Suspense } from "react";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";

const sections = {
  models: lazy(() => import("./ModelsConfigSection")),
  dialogue: lazy(() => import("./DialogueConfigSection")),
  persona: lazy(() => import("./AiConfigPersonaSection")),
  session: lazy(() => import("./SessionConfigSection")),
  memory: lazy(() => import("./MemoryConfigSection")),
  tools: lazy(() => import("./ToolsConfigSection")),
  knowledge: lazy(() => import("./KnowledgeConfigSection")),
  sticker: lazy(() => import("./StickerConfigSection")),
  budget: lazy(() => import("./BudgetConfigSection")),
  advanced: lazy(() => import("./AdvancedConfigSection")),
};

export default function ConfigSectionBody({ activeId, onSaveState }: {
  activeId: keyof typeof sections;
  onSaveState?: AiConfigSaveStateHandler;
}) {
  const Section = sections[activeId];
  return (
    <Suspense fallback={<ConsoleBlockSkeleton />}>
      <Section onSaveState={onSaveState} />
    </Suspense>
  );
}
