import { expect, it } from "vitest";
import { queryKeys } from "./queryKeys";

it("preserves separate full and navigation store keys", () => {
  expect(queryKeys.officialExtensions).toEqual(["official-extensions"]);
  expect(queryKeys.communityStore).toEqual(["community-store"]);
  expect(queryKeys.navNotice.officialExtensions).toEqual(["plugins-official-extensions", "nav-notice"]);
  expect(queryKeys.navNotice.communityStore).toEqual(["plugins-community-store", "nav-notice"]);
});

it("scopes rows and log searches to their invalidation prefixes", () => {
  expect(queryKeys.pluginRow("a")).toEqual([...queryKeys.pluginRows, "a"]);
  expect(queryKeys.logs.errors("bot", "abc")).toEqual([...queryKeys.logs.allErrors, "bot", "abc"]);
});
