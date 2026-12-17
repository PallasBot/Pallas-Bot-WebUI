import { describe, expect, it } from "vitest";
import { activeAiWorkspaceItem, canonicalSessionSearch, aiWorkspaceLink, AI_WORKSPACE_ITEMS } from "./aiWorkspaceNav";

describe("AI workspace sections", () => {
  it("keeps the simplified navigation groups in order", () => {
    expect([...new Set(AI_WORKSPACE_ITEMS.map(({ section }) => section))]).toEqual([
      "基础配置", "学习与记忆", "AI 观测",
    ]);
    expect(AI_WORKSPACE_ITEMS.filter(({ section }) => section === "AI 观测").map(({ label }) => label))
      .toEqual(["运行概览", "用量统计", "会话记录", "回复诊断"]);
  });

  it.each([
    ["/ai/config/provider", "?panel=tasks", "AI 配置"],
    ["/ai/config/provider", "?panel=routing", "AI 配置"],
    ["/ai/config/persona", "", "AI 配置"],
    ["/ai/config/dialogue", "?panel=search", "AI 配置"],
    ["/ai/config/dialogue", "?panel=sources", "AI 配置"],
    ["/ai/config/memory", "", "AI 配置"],
    ["/ai/config/tools", "", "AI 配置"],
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

it("uses only the account when entering or leaving the session workspace", () => {
  expect(aiWorkspaceLink("/ai/session#list", "/ai/learning", "?bot=10001&group=20002&scene=group_chat"))
    .toBe("/ai/session?bot=10001#list");
  expect(canonicalSessionSearch("?bot=10001&group=20002&scene=group_chat&view=recent")).toBe("?bot=10001&view=recent");
  expect(aiWorkspaceLink("/ai/memory", "/ai/session", "?bot=10001&group=20002")).toBe("/ai/memory?bot=10001");
  expect(aiWorkspaceLink("/ai/session?bot=10002", "/ai/learning", "?bot=10001&group=20002")).toBe("/ai/session?bot=10002");
});
