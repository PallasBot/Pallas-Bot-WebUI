import { describe, expect, it } from "vitest";
import { activeAiWorkspaceItem, aiWorkspaceLink, AI_WORKSPACE_ITEMS } from "./aiWorkspaceNav";

describe("AI workspace sections", () => {
  it("shows the four agreed groups in order, keeping runtime detail pages inside overview", () => {
    expect([...new Set(AI_WORKSPACE_ITEMS.map(({ section }) => section))]).toEqual([
      "基础配置", "能力配置", "学习与记忆", "AI 观测",
    ]);
    expect(AI_WORKSPACE_ITEMS.filter(({ section }) => section === "AI 观测").map(({ label }) => label))
      .toEqual(["运行概览", "用量统计", "会话记录", "回复诊断"]);
  });

  it.each([
    ["/ai/config/provider", "?panel=tasks", "任务编排"],
    ["/ai/config/provider", "?panel=routing", "模型与提供方"],
    ["/ai/config/persona", "", "人格配置"],
    ["/ai/config/dialogue", "?panel=search", "联网搜索"],
    ["/ai/config/dialogue", "?panel=sources", "知识库与语料"],
    ["/ai/config/dialogue", "?panel=raw", "对话策略"],
    ["/ai/statistics", "", "用量统计"],
    ["/ai/tasks", "", "运行概览"],
    ["/ai/logs", "", "运行概览"],
    ["/ai/governance", "?tab=people", "记忆"],
  ])("selects a unique destination for %s%s", (path, query, label) => {
    expect(activeAiWorkspaceItem(path, query)?.label).toBe(label);
  });

  it("keeps the AI group across diagnostics and memory, but not the previous view", () => {
    expect(aiWorkspaceLink("/ai/memory?view=people", "/ai/diagnostics", "?bot=10001&group=20002&tab=stale"))
      .toBe("/ai/memory?view=people&bot=10001&group=20002");
  });
});

it("adds emoji labeling to the AI workspace without losing group context on return", () => {
  expect(activeAiWorkspaceItem("/ai/sticker-labels", "")?.label).toBe("表情标注");
  const url = aiWorkspaceLink("/ai/sticker-labels", "/ai/learning", "?bot=10001&group=20002");
  expect(url).toBe("/ai/sticker-labels?bot=10001&group=20002");
  expect(aiWorkspaceLink("/ai/learning", "/ai/sticker-labels", new URL(url, "https://example.invalid").search))
    .toBe("/ai/learning?bot=10001&group=20002");
});
