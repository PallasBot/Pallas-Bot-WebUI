import { QueryClient } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { invalidatePluginsCache } from "@/api/consoleApi";
import { invalidatePluginCatalogQueries } from "./catalogQueryInvalidation";

vi.mock("@/api/consoleApi", () => ({ invalidatePluginsCache: vi.fn(), invalidateInstancesCache: vi.fn() }));

it("clears the module cache before invalidating all catalog consumers", async () => {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const keys = [
    ["plugins"], ["plugins-catalog"], ["plugin-row", "demo"], ["home-overview"],
    ["official-extensions"], ["community-store"], ["plugins-official-extensions", "nav-notice"],
    ["plugins-community-store", "nav-notice"], ["charts-plugin-catalog"],
  ];
  for (const key of [...keys, ["health"]]) client.setQueryData(key, []);
  await invalidatePluginCatalogQueries(client);
  expect(invalidatePluginsCache).toHaveBeenCalledBefore(invalidate);
  for (const key of keys) expect(client.getQueryState(key)?.isInvalidated, key.join("/")).toBe(true);
  expect(client.getQueryState(["health"])?.isInvalidated).toBe(false);
  client.clear();
});
