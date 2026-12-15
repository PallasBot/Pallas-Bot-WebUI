import { describe, expect, it } from "vitest";
import { FALLBACK_FIELD_LABELS, llmBotFieldGroupsForMode } from "../src/config/configFieldLabels";

describe("configFieldLabels", () => {
  it("keeps simple dialogue mode limited to essential groups", () => {
    const groups = llmBotFieldGroupsForMode(true);

    expect(groups.map((group) => group.title)).toEqual([
      "功能开关",
      "发言感知",
      "联网搜索",
      "学习闭环",
      "记忆与知识",
    ]);
    expect(groups.every((group) => group.tier === "essential")).toBe(true);
    expect(groups.flatMap((group) => group.keys)).not.toContain("ai_server_host");
    expect(groups.flatMap((group) => group.keys)).not.toContain("ai_server_port");
  });

  it("places all web search backends in the web search group", () => {
    const group = llmBotFieldGroupsForMode(false).find((item) => item.title === "联网搜索");

    expect(group?.keys).toEqual([
      "keenable_api_key",
      "deepseek_search_api_key",
      "web_search_api_url",
      "tavily_api_key",
    ]);
    expect(FALLBACK_FIELD_LABELS.keenable_api_key).toBe("Keenable 搜索密钥（可选）");
    expect(FALLBACK_FIELD_LABELS.deepseek_search_api_key).toBe("DeepSeek Search API 密钥（可选）");
  });
});
