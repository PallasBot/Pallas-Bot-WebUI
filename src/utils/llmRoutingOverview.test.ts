import { describe, expect, it } from "vitest";
import type { LlmProvidersConfig, LlmProviderRow } from "@/api/console";
import { summarizeTaskRouting } from "./llmRoutingOverview";

function provider(id: string, fields: Partial<LlmProviderRow> = {}): LlmProviderRow {
  return {
    id, kind: "remote", enabled: true, base_url: "https://example.test/v1",
    api_key_env: "", default_model: id + "-default", task_models: {}, ...fields,
  };
}

describe("task routing overview", () => {
  it("shows explicit routes before per-task, tier and global backups", () => {
    const doc: LlmProvidersConfig = {
      providers: [provider("A", { task_models: { llm_chat: "chat" } }), provider("B"), provider("C"), provider("D")],
      routing: {
        tasks: { llm_chat: "A" }, task_backups: { llm_chat: "A" }, task_backup_models: { llm_chat: "small" },
        tier_backups: { high: "B" }, tier_backup_models: { high: "reason" }, chain_fallback: ["A", "C", "C", "D"],
      },
    };
    const row = summarizeTaskRouting(doc, {}).find((item) => item.task === "llm_chat");
    expect(row?.candidates.map((c) => [c.providerId, c.model, c.source])).toEqual([
      ["A", "chat", "任务主线路"], ["A", "small", "任务备用"], ["B", "reason", "档位备用"],
      ["C", "C-default", "全局备用"], ["D", "D-default", "全局备用"],
    ]);
    expect(summarizeTaskRouting(doc, {}).find((item) => item.task === "sticker_vision")?.candidates
      .some((c) => c.source === "档位备用")).toBe(false);
  });

  it("skips disabled and incomplete endpoints and respects local model overrides", () => {
    const doc: LlmProvidersConfig = {
      providers: [provider("A", { enabled: false }), provider("B", { base_url: "" }),
        provider("Ollama", { kind: "local", base_url: "" })],
      routing: { tasks: { llm_chat: "A" }, chain_fallback: ["B", "Ollama"] },
    };
    const row = summarizeTaskRouting(doc, { local_multi_model_enabled: true, task_models: { llm_chat: "qwen" } })
      .find((item) => item.task === "llm_chat");
    expect(row).toMatchObject({ skippedPrimary: true, candidates: [{ providerId: "Ollama", model: "qwen" }] });
  });
});
