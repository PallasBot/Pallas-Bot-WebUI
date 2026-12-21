import { describe, expect, it } from "vitest";
import { activeAiWorkspaceItem, aiRouteUsesScope, aiWorkspaceLink, AI_WORKSPACE_ITEMS, canonicalAiHref } from "./aiWorkspaceNav";

describe("AI workspace sections", () => {
  it("keeps the simplified navigation groups in order", () => {
    expect([...new Set(AI_WORKSPACE_ITEMS.map(({ section }) => section))]).toEqual([
      "基础配置", "学习与记忆", "AI 观测",
    ]);
    expect(AI_WORKSPACE_ITEMS.filter(({ section }) => section === "AI 观测").map(({ label }) => label))
      .toEqual(["运行概览", "任务", "用量统计", "会话记录", "回复诊断"]);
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
    ["/ai/tasks", "", "任务"],
    ["/ai/logs", "", "运行概览"],
    ["/ai/governance", "?tab=people", "人物"],
    ["/ai/memory", "?view=people", "人物"],
    ["/ai/people", "", "人物"],
  ])("selects a unique destination for %s%s", (path, query, label) => {
    expect(activeAiWorkspaceItem(path, query)?.label).toBe(label);
  });

  it("keeps the AI group across diagnostics and memory, but not the previous view", () => {
    expect(aiWorkspaceLink("/ai/memory?view=people", "/ai/diagnostics", "?bot=10001&group=20002&tab=stale"))
      .toBe("/ai/memory?view=people&bot=10001&group=20002");
  });
});

const selected = "bot=10001&group=20002&scene=group_chat";

it.each([
  "/ai/config/provider", "/ai/config/tools", "/ai/config/search", "/ai/config/learning",
  "/ai/config/dialogue?panel=search", "/ai/overview", "/ai/statistics", "/ai/logs", "/ai/tools", "/ai/sticker-labels",
])("does not leak group context into %s", (target) => {
  expect(aiWorkspaceLink(target, "/ai/learning", `?${selected}`)).toBe(target);
});

it.each([
  "/ai/tasks", "/ai/learning", "/ai/memory", "/ai/people", "/ai/diagnostics",
  "/ai/config/persona", "/ai/config/memory",
])("keeps scope when the destination needs it: %s", (target) => {
  expect(aiWorkspaceLink(target, "/ai/learning", `?${selected}&tab=private-to-learning`)).toBe(`${target}?${selected}`);
});

it("cleans legacy global URLs without removing their own panel or anchor", () => {
  expect(canonicalAiHref(`/ai/config/provider?panel=tasks&${selected}#providers`))
    .toBe("/ai/config/provider?panel=tasks#providers");
  expect(canonicalAiHref(`/ai/config/dialogue?panel=search&${selected}`))
    .toBe("/ai/config/dialogue?panel=search");
  expect(canonicalAiHref(`/ai/config/dialogue?panel=memory&${selected}`))
    .toBe(`/ai/config/dialogue?panel=memory&${selected}`);
  expect(aiWorkspaceLink("/ai/config/persona#group-profile", "/ai/learning", `?${selected}`))
    .toBe(`/ai/config/persona?${selected}#group-profile`);
  expect(canonicalAiHref(`/charts?${selected}`)).toBe(`/charts?${selected}`);
});

it("recovers a remembered scope only after visiting a global AI page", () => {
  expect(activeAiWorkspaceItem("/ai/sticker-labels", "")?.label).toBe("表情标注");
  expect(aiRouteUsesScope("/ai/sticker-labels")).toBe(false);
  expect(aiWorkspaceLink("/ai/learning", "/ai/config/provider", "?bot=999", selected))
    .toBe(`/ai/learning?${selected}`);
  expect(aiWorkspaceLink("/ai/learning", "/ai/config/provider", `?${selected}`)).toBe("/ai/learning");
  expect(aiWorkspaceLink("/ai/learning", "/ai/memory", "", selected)).toBe("/ai/learning");
  expect(aiWorkspaceLink("/ai/learning", "/charts", "", selected)).toBe("/ai/learning");
});

it("does not combine an explicitly selected Bot with another Bot’s remembered group", () => {
  expect(aiWorkspaceLink("/ai/config/persona?bot=10002#group-profile", "/ai/memory", selected))
    .toBe("/ai/config/persona?bot=10002#group-profile");
});

it("carries only the account into sessions and restores a remembered group only for the same account", () => {
  expect(aiWorkspaceLink("/ai/session", "/ai/learning", `?${selected}`)).toBe("/ai/session?bot=10001");
  expect(canonicalAiHref(`/ai/history?${selected}&view=recent#list`)).toBe("/ai/history?bot=10001&view=recent#list");
  expect(aiWorkspaceLink("/ai/memory", "/ai/session", "?bot=10001", selected)).toBe(`/ai/memory?${selected}`);
  expect(aiWorkspaceLink("/ai/memory", "/ai/session", "?bot=10002", selected)).toBe("/ai/memory?bot=10002");
  expect(aiWorkspaceLink("/ai/memory", "/ai/session", "", selected)).toBe("/ai/memory");
});
