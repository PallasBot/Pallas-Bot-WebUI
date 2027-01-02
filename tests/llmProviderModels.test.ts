import type { LlmProviderRow } from "../src/api/console";
import { providerEfforts } from "../src/config/llmProviderPresets";
import { describe, expect, it } from "vitest";
import {
  modelDiscoveryOptionsForProvider,
  modelAfterProviderChange,
  providerCommonModels,
  providerDefaultModel,
  modelOptionsForProvider,
} from "../src/utils/llmProviderModels";

const providers = [
  {
    id: "deepseek",
    default_model: "deepseek-chat",
    task_models: { chat: "deepseek-reasoner" },
  },
  {
    id: "openai",
    default_model: "gpt-4o-mini",
    task_models: { chat: "gpt-4o" },
  },
];

const fetched = {
  deepseek: ["deepseek-chat", "deepseek-reasoner", "deepseek-v3"],
  openai: ["gpt-4o-mini", "gpt-4o", "o1-mini"],
};

describe("modelOptionsForProvider", () => {
  it("only returns models for the selected provider", () => {
    expect(modelOptionsForProvider("deepseek", providers, fetched)).toEqual([
      "deepseek-chat",
      "deepseek-reasoner",
      "deepseek-v3",
    ]);
    expect(modelOptionsForProvider("openai", providers, fetched)).toEqual([
      "gpt-4o-mini",
      "gpt-4o",
      "o1-mini",
    ]);
  });

  it("does not leak other providers' models even if they appear in global caches", () => {
    const polluted = {
      ...fetched,
      // 模拟旧逻辑把全员模型塞进某一侧缓存也不应跨服务商出现
    };
    const opts = modelOptionsForProvider("deepseek", providers, polluted);
    expect(opts).not.toContain("gpt-4o");
    expect(opts).not.toContain("o1-mini");
  });

  it("returns empty when provider is missing or blank", () => {
    expect(modelOptionsForProvider("", providers, fetched)).toEqual([]);
    expect(modelOptionsForProvider("ghost", providers, fetched)).toEqual([]);
  });
});

describe("providerDefaultModel", () => {
  it("returns only the selected provider default for common options", () => {
    expect(providerDefaultModel("deepseek", providers)).toBe("deepseek-chat");
    expect(providerDefaultModel("openai", providers)).toBe("gpt-4o-mini");
  });

  it("returns empty when the provider is missing or has no default model", () => {
    expect(providerDefaultModel("ghost", providers)).toBe("");
    expect(providerDefaultModel("", providers)).toBe("");
    expect(providerDefaultModel("bare", [{ id: "bare" }])).toBe("");
  });
});

describe("registered provider models", () => {
  const registered = [
    {
      id: "deepseek",
      default_model: "deepseek-chat",
      models: [
        { model_id: "chat", name: "deepseek-chat" },
        { model_id: "reasoner", name: "deepseek-reasoner" },
      ],
    },
  ];

  it("puts the default model first in common options", () => {
    expect(providerCommonModels("deepseek", registered)).toEqual([
      "deepseek-chat",
      "deepseek-reasoner",
    ]);
  });

  it("keeps registered models available in discovery options", () => {
    expect(modelDiscoveryOptionsForProvider("deepseek", registered, {
      deepseek: ["deepseek-chat", "deepseek-reasoner", "deepseek-v3"],
    })).toEqual(["deepseek-chat", "deepseek-reasoner", "deepseek-v3"]);
  });
});

describe("modelAfterProviderChange", () => {
  it("keeps model when it belongs to the next provider", () => {
    expect(modelAfterProviderChange("openai", "gpt-4o", providers, fetched)).toBe("gpt-4o");
  });

  it("clears model when it does not belong to the next provider", () => {
    expect(modelAfterProviderChange("deepseek", "gpt-4o", providers, fetched)).toBe("");
  });
});

it("resolves effort choices for each model and preserves a legacy selection across protocol changes", () => {
  const provider = { default_model: "openai/GPT-6", base_url: "", request_method: "chat_completions" } as LlmProviderRow;
  const ids = (name: string, model_effort = "") => providerEfforts(provider, { name, model_effort }).options.map(item => item.id);
  expect(ids("gpt-6-luna")).toContain("max");
  expect(ids("gpt-6.1-terra")).not.toContain("minimal");
  expect(ids("openai/GPT-6")).toContain("xhigh");
  expect(ids("openai/GPT-6")).not.toContain("enable");
  expect(ids("deepseek/deepseek-flash")).toContain("max");
  expect(ids("deepseek/deepseek-flash")).not.toContain("medium");
  expect(ids("deepseek/deepseek-flash", "medium")).toContain("medium");
  provider.request_method = "anthropic_messages";
  expect(ids("claude")).not.toContain("minimal");
  expect(providerEfforts(provider).label("xhigh")).toContain("16,384");
  expect(providerEfforts(provider, { name: "custom" }).compat).toBeFalsy();
});
