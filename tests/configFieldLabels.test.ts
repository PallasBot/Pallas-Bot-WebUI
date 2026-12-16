import { describe, expect, it } from "vitest";
import { FALLBACK_FIELD_LABELS, HIDDEN_LLM_STRATEGY_FIELDS, LLM_WEB_SEARCH_KEYS, llmBotFieldGroupsForMode } from "../src/config/configFieldLabels";

describe("configFieldLabels", () => {
  it("keeps simple dialogue mode limited to essential groups", () => {
    const groups = llmBotFieldGroupsForMode(true);

    expect(groups.map((group) => group.title)).toEqual([
      "功能开关",
      "发言感知",
      "学习闭环",
      "记忆与知识",
    ]);
    expect(groups.every((group) => group.tier === "essential")).toBe(true);
    expect(groups.flatMap((group) => group.keys)).not.toContain("ai_server_host");
    expect(groups.flatMap((group) => group.keys)).not.toContain("ai_server_port");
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
});
