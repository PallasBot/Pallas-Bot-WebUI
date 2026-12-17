import { expect, it } from "vitest";
import { configRefreshKeys } from "./aiConfigRefresh";
import { AI_CONFIG_ROUTE_ITEMS, AI_CONFIG_ROUTE_REDIRECTS, resolveConfigSection } from "./aiConfigSections";
it("has ten directly reachable configuration tasks", () => {
  expect(AI_CONFIG_ROUTE_ITEMS).toHaveLength(10);
  for (const { id, path } of AI_CONFIG_ROUTE_ITEMS) {
    expect(resolveConfigSection(path.split("/").at(-1), "")).toBe(id);
  }
});
it.each([
  ["dialogue", "?panel=memory", "memory"],
  ["dialogue", "?panel=search", "tools"],
  ["dialogue", "?panel=source", "dialogue"],
  ["provider", "?panel=runtime", "models"],
  ["missing", "", "models"],
])("keeps legacy section %s %s", (id, search, expected) => {
  expect(resolveConfigSection(id, search)).toBe(expected);
});
it("retains legacy dedicated redirects", () => {
  expect(AI_CONFIG_ROUTE_REDIRECTS).toMatchObject({
    media: "/ai/config/advanced#adv-drink",
    diagnostics: "/ai/config/advanced#adv-request",
    search: "/ai/config/tools?panel=search",
    learning: "/ai/config/budget",
  });
});
it("refreshes the current task and service state rather than all AI resources", () => {
  expect(configRefreshKeys("budget")).toEqual([["common-config", "llm"], ["llm-chat-budget-usage"]]);
  expect(configRefreshKeys("memory")).not.toContainEqual(["llm-providers-config"]);
  expect(configRefreshKeys("knowledge")).toContainEqual(["common-config", "arknights_kb"]);
  expect(configRefreshKeys("dialogue")).toContainEqual(["common-config-raw", "llm"]);
});
