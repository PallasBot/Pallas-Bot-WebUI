import { describe, expect, it } from "vitest";
import {
  FALLBACK_FIELD_LABELS,
  HIDDEN_LLM_STRATEGY_FIELDS,
  LEGACY_FIELD_LABELS,
  LLM_DAILY_BUDGET_DETAIL_KEYS,
  LLM_MEDIA_KEYS,
  LLM_MEMORY_DETAIL_KEYS,
  LLM_SESSION_DETAIL_KEYS,
  LLM_TOOLS_PANEL_KEYS,
  LLM_WEB_SEARCH_KEYS,
  llmBotFieldGroupsForMode,
} from "../src/config/configFieldLabels";
import { LLM_WEBUI_FIELD_KEY_SET } from "../src/config/llmFieldKeys.generated";

describe("configFieldLabels", () => {
  it("keeps simple dialogue mode limited to essential groups", () => {
    const groups = llmBotFieldGroupsForMode(true);

    expect(groups.map((group) => group.title)).toEqual([
      "对话服务",
      "发言触发",
    ]);
    expect(groups.every((group) => group.tier === "essential")).toBe(true);
    expect(groups.flatMap((group) => group.keys)).not.toContain("ai_server_host");
    expect(groups.flatMap((group) => group.keys)).not.toContain("ai_server_port");
  });

  it("separates reply gating, output filtering and concurrency without duplicating fields", () => {
    const groups = llmBotFieldGroupsForMode(false);
    const areaFor = (key: string) => groups.find((group) => group.keys.includes(key))?.area;
    expect(areaFor("llm_reply_gate_enabled")).toBe("timing");
    expect(areaFor("llm_output_filter_enabled")).toBe("reply");
    expect(areaFor("llm_chat_max_concurrency")).toBe("queue");
    expect(areaFor("llm_governance_enabled")).toBe("queue");
    const keys = groups.flatMap((group) => [...group.keys]);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("keeps search credentials in their own panel without duplicating them in strategy", () => {
    expect(LLM_WEB_SEARCH_KEYS).toEqual([
      "keenable_api_key",
      "deepseek_search_api_key",
      "web_search_api_url",
      "tavily_api_key",
    ]);
    const strategy = llmBotFieldGroupsForMode(false).flatMap((group) => group.keys);
    for (const key of LLM_WEB_SEARCH_KEYS) {
      expect(strategy).not.toContain(key);
      expect(HIDDEN_LLM_STRATEGY_FIELDS.has(key)).toBe(true);
    }
    expect(FALLBACK_FIELD_LABELS.keenable_api_key).toBe("Keenable 搜索密钥（可选）");
    expect(FALLBACK_FIELD_LABELS.deepseek_search_api_key).toBe("DeepSeek Search API 密钥（可选）");
  });

  it("assigns every backend llm field to exactly one surface", () => {
    const strategyKeys = llmBotFieldGroupsForMode(false).flatMap((group) => [...group.keys]);
    const strategySet = new Set(strategyKeys);
    expect(strategySet.size).toBe(strategyKeys.length);
    for (const key of strategySet) {
      expect(HIDDEN_LLM_STRATEGY_FIELDS.has(key)).toBe(false);
    }
    const rest = [...LLM_WEBUI_FIELD_KEY_SET].filter(
      (key) => !strategySet.has(key) && !HIDDEN_LLM_STRATEGY_FIELDS.has(key),
    );
    expect(rest).toEqual([]);

    const subpanels = [
      LLM_SESSION_DETAIL_KEYS,
      LLM_MEMORY_DETAIL_KEYS,
      LLM_DAILY_BUDGET_DETAIL_KEYS,
      LLM_WEB_SEARCH_KEYS,
      LLM_MEDIA_KEYS,
      LLM_TOOLS_PANEL_KEYS,
    ];
    const seen = new Set<string>();
    for (const keys of subpanels) {
      for (const key of keys) {
        expect(LLM_WEBUI_FIELD_KEY_SET.has(key)).toBe(true);
        expect(seen.has(key)).toBe(false);
        expect(strategySet.has(key)).toBe(false);
        expect(HIDDEN_LLM_STRATEGY_FIELDS.has(key)).toBe(true);
        seen.add(key);
      }
    }
    for (const group of llmBotFieldGroupsForMode(false)) {
      for (const key of group.keys) {
        expect(LLM_WEBUI_FIELD_KEY_SET.has(key)).toBe(true);
      }
    }
  });

  it("rejects stale fallback labels and retired field references", () => {
    for (const key of Object.keys(FALLBACK_FIELD_LABELS)) {
      expect(LLM_WEBUI_FIELD_KEY_SET.has(key)).toBe(true);
    }
    for (const key of Object.keys(LEGACY_FIELD_LABELS)) {
      expect(LLM_WEBUI_FIELD_KEY_SET.has(key)).toBe(true);
    }
    const referenced = [
      ...llmBotFieldGroupsForMode(false).flatMap((group) => [...group.keys]),
      ...LLM_SESSION_DETAIL_KEYS,
      ...LLM_MEMORY_DETAIL_KEYS,
      ...LLM_DAILY_BUDGET_DETAIL_KEYS,
      ...LLM_WEB_SEARCH_KEYS,
      ...LLM_MEDIA_KEYS,
      ...LLM_TOOLS_PANEL_KEYS,
      ...HIDDEN_LLM_STRATEGY_FIELDS,
    ];
    for (const key of referenced) {
      expect(LLM_WEBUI_FIELD_KEY_SET.has(key)).toBe(true);
    }
  });
});
