import { describe, expect, it } from "vitest";
import { AI_OBSERVATION_DEFAULT_PATH, AI_OBSERVATION_SECTIONS } from "@/config/aiObservationSections";
import { MAIN_NAV_ITEMS, isNavActive, mainNavItemForPath } from "@/config/mainNav";

describe("AI observation sidebar matching", () => {
  it.each(AI_OBSERVATION_SECTIONS.filter(({ id }) => id !== "tasks"))("matches configured section $id and its nested paths", ({ path }) => {
    expect(isNavActive(path, AI_OBSERVATION_DEFAULT_PATH)).toBe(true);
    expect(mainNavItemForPath(`${path}/`)?.label).toBe("AI 观测");
    expect(mainNavItemForPath(`${path}/details`)?.label).toBe("AI 观测");
    expect(isNavActive(`${path}-different`, AI_OBSERVATION_DEFAULT_PATH)).toBe(false);
  });

  it("maps /tasks to the standalone Tasks entry instead of AI observation", () => {
    expect(isNavActive("/tasks", AI_OBSERVATION_DEFAULT_PATH)).toBe(false);
    expect(mainNavItemForPath("/tasks")?.label).toBe("任务");
    expect(mainNavItemForPath("/tasks/")?.label).toBe("任务");
  });

  it.each(["/ai", "/ai/home", "/ai/history", "/ai/wizard"])("preserves the legacy match for %s", (path) => {
    expect(mainNavItemForPath(path)?.label).toBe("AI 观测");
  });

  it.each(["/ai/governance", "/ai/config/dialogue", "/ai/tools", "/media"])("doesn't select observation for %s", (path) => {
    expect(isNavActive(path, AI_OBSERVATION_DEFAULT_PATH)).toBe(false);
  });
});


describe("日志报错子页", () => {
  it("不再有独立导航项，旧路径仍归属运行日志", () => {
    expect(MAIN_NAV_ITEMS.some(({ to }) => to === "/log-errors")).toBe(false);
    expect(isNavActive("/log-errors", "/logs")).toBe(true);
    expect(isNavActive("/log-errors/", "/logs")).toBe(true);
    expect(isNavActive("/log-errors-elsewhere", "/logs")).toBe(false);
    expect(mainNavItemForPath("/log-errors")?.to).toBe("/logs");
  });
});

describe("社区投稿子页", () => {
  it("移除独立导航，旧路径归属统计与语料", () => {
    expect(MAIN_NAV_ITEMS.some(({ to }) => to === "/community-gallery")).toBe(false);
    expect(mainNavItemForPath("/community-gallery")?.to).toBe("/community");
    expect(mainNavItemForPath("/community-gallery/")?.to).toBe("/community");
    expect(isNavActive("/community-gallery-other", "/community")).toBe(false);
  });
});

it("复读、任务和基础配置在接入与社交分组前，仍是独立入口", () => {
  const group = MAIN_NAV_ITEMS.findIndex(item => item.section === "接入与社交");
  expect(MAIN_NAV_ITEMS.slice(group - 3, group).map(({ to, section }) => [to, section]))
    .toEqual([["/repeater", ""], ["/tasks", ""], ["/settings", ""]]);
});
