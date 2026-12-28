import { describe, expect, it } from "vitest";
import type { LlmProvidersConfig, LlmProviderRow } from "@/api/console";
import { summarizeTaskRouting } from "./llmRoutingOverview";
import { applyTaskRoutes, foldTaskRoutes } from "./llmTierRouting";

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

describe("explicit task backup removal", () => {
  it("does not resurrect a cleared task backup from another task's tier summary or global chain", () => {
    const doc: LlmProvidersConfig = {
      providers: [provider("cpa", { default_model: "gpt-6-luna" }), provider("other")],
      routing: {
        route_source: "tasks",
        tasks: { llm_chat: "cpa", drunk: "cpa", turn_decision: "other" },
        task_backups: { drunk: "cpa" }, task_backup_models: { drunk: "deepseek/deepseek-flash" },
        tier_backups: { high: "cpa" }, tier_backup_models: { high: "deepseek/deepseek-flash" },
        chain_fallback: ["cpa", "other"],
      },
    };
    const rows = summarizeTaskRouting(doc, {});
    expect(rows.find((row) => row.task === "llm_chat")?.candidates).toEqual([
      { providerId: "cpa", model: "gpt-6-luna", source: "任务主线路" },
    ]);
    expect(rows.find((row) => row.task === "drunk")?.candidates.map((row) => row.model))
      .toEqual(["gpt-6-luna", "deepseek/deepseek-flash"]);
    expect(rows.find((row) => row.task === "turn_decision")?.candidates.map((row) => row.model))
      .toEqual([]);
    // Unassigned tasks can still use the global chain.
    expect(rows.find((row) => row.task === "memory_episode")?.candidates.map((row) => row.providerId))
      .toEqual(["cpa", "other"]);
  });

  it("removes the backup after editing, saving and reloading the task routes", () => {
    const doc: LlmProvidersConfig = {
      providers: [provider("cpa", { default_model: "gpt-6-luna" }), provider("other")],
      routing: {
        route_source: "tiers",
        tasks: { llm_chat: "cpa", drunk: "cpa", turn_decision: "other" },
        task_backups: { llm_chat: "cpa", drunk: "cpa" },
        task_backup_models: { llm_chat: "deepseek", drunk: "deepseek" },
        tier_backups: { high: "cpa" }, tier_backup_models: { high: "deepseek" },
        chain_fallback: ["cpa", "other"],
      },
    };
    const routes = foldTaskRoutes(doc);
    routes.llm_chat.backup = { providerId: "", model: "" };
    const saved = JSON.parse(JSON.stringify(applyTaskRoutes(doc, routes))) as LlmProvidersConfig;
    expect(foldTaskRoutes(saved).llm_chat.backup).toEqual({ providerId: "", model: "" });
    expect(summarizeTaskRouting(saved, {}).find((row) => row.task === "llm_chat")?.candidates)
      .toEqual([{ providerId: "cpa", model: "gpt-6-luna", source: "任务主线路" }]);
    expect(summarizeTaskRouting(saved, {}).find((row) => row.task === "drunk")?.candidates.map((row) => row.model))
      .toEqual(["gpt-6-luna", "deepseek"]);
  });

  it("does not treat the other tier's primary provider as a backup when a tier backup is cleared", () => {
    const doc: LlmProvidersConfig = {
      providers: [provider("A"), provider("B")],
      routing: { route_source: "tiers", tasks: { llm_chat: "A", turn_decision: "B" },
        tier_backups: { low: "A" }, chain_fallback: ["A", "B"] },
    };
    const rows = summarizeTaskRouting(doc, {});
    expect(rows.find((row) => row.task === "llm_chat")?.candidates.map((row) => row.providerId)).toEqual(["A"]);
    expect(rows.find((row) => row.task === "turn_decision")?.candidates.map((row) => row.providerId)).toEqual([]);
  });
});

it("enables decision only for explicitly selected models, preserves it through bulk tier edits, and clears it", () => {
  const doc: LlmProvidersConfig = {
    providers: [provider("A"), provider("B")],
    routing: { tasks: { turn_decision: "A" }, chain_fallback: ["B"], tier_backups: { low: "B" } },
  };
  const row = (value: LlmProvidersConfig) => summarizeTaskRouting(value, {}).find((item) => item.task === "turn_decision");
  expect(row(doc)?.candidates).toEqual([]);
  const routes = foldTaskRoutes(doc);
  expect(routes.turn_decision.primary.model).toBe("");
  routes.turn_decision.primary.model = "decision";
  routes.turn_decision.backup = { providerId: "B", model: "backup" };
  const configured = applyTaskRoutes(doc, routes);
  expect(row(configured)?.candidates.map((candidate) => candidate.model)).toEqual(["decision", "backup"]);
  const cleared = foldTaskRoutes(configured);
  cleared.turn_decision.primary.model = "";
  cleared.turn_decision.backup.model = "";
  expect(row(applyTaskRoutes(configured, cleared))?.candidates).toEqual([]);
});

it("uses each local instance's own default or tier and preserves explicitly assigned models", () => {
  const doc: LlmProvidersConfig = {
    providers: [
      provider("ollamaA", { kind: "local", base_url: "http://a:11434", task_models: { drunk: "a-explicit" } }),
      provider("ollamaB", { kind: "local", base_url: "http://b:11434" }),
    ],
    routing: { chain_fallback: [], route_source: "tasks", tasks: { llm_chat: "ollamaA", drunk: "ollamaA", affect_refine: "ollamaB", turn_decision: "ollamaA" },
      task_backups: { llm_chat: "ollamaB" }, task_backup_models: { llm_chat: "b-explicit" } },
  };
  const rows = summarizeTaskRouting(doc, { llm_model: "legacy-global" }, {
    ollamaA: { llm_model: "a-default", local_multi_model_enabled: true, task_models: { llm_chat: "a-tier", drunk: "a-tier-drunk" } },
    ollamaB: { llm_model: "b-default", local_multi_model_enabled: false, task_models: { affect_refine: "b-ignored-tier" } },
  });
  expect(rows.find(row => row.task === "llm_chat")?.candidates.map(c => c.model)).toEqual(["a-tier", "b-explicit"]);
  expect(rows.find(row => row.task === "drunk")?.candidates.map(c => c.model)).toEqual(["a-explicit"]);
  expect(rows.find(row => row.task === "affect_refine")?.candidates.map(c => c.model)).toEqual(["b-default"]);
  expect(rows.find(row => row.task === "turn_decision")?.candidates).toEqual([]);
});

it("does not leak legacy or another scoped default when a local instance is not yet confirmed", () => {
  const doc: LlmProvidersConfig = {
    providers: [provider("A", { kind: "local" }), provider("B", { kind: "local" })],
    routing: { chain_fallback: [], tasks: { llm_chat: "B" } },
  };
  const row = summarizeTaskRouting(doc, { llm_model: "legacy-global", local_multi_model_enabled: true }, {
    A: { llm_model: "A-runtime" },
  }).find(item => item.task === "llm_chat");
  expect(row?.candidates.map(c => c.model)).toEqual(["B-default"]);
});
