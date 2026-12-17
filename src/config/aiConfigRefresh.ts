/** Only invalidate the current task plus the service flag; registered panel actions override this fallback. */
export function configRefreshKeys(activeId: string | null): string[][] {
  const common = [["common-config", "llm"]];
  const extra: Record<string, string[][]> = {
    models: [["llm-providers-config"], ["llm-model-admin"]],
    dialogue: [["common-config-raw", "llm"]],
    persona: [["base-prompt-content"], ["prompt-overrides"], ["prompt-preview"]],
    memory: [["llm-embedding-status"]],
    tools: [["llm-tools-catalog"]],
    knowledge: [["common-config", "arknights_kb"], ["common-config-raw", "arknights_kb"], ["conversation-kernel-knowledge-sources"], ["conversation-kernel-knowledge-source-detail"]],
    budget: [["llm-chat-budget-usage"]],
    advanced: [["common-config-raw", "llm"]],
  };
  return [...common, ...(activeId ? extra[activeId] ?? [] : [])];
}
