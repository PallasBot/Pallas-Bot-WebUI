/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import {
  PLUGIN_STORE_SEEN_IDS_KEY,
  PLUGIN_STORE_SEEN_UPDATE_IDS_KEY,
  countNewPluginStoreIds,
  countAvailablePluginUpdates,
  ensurePluginStoreSeenBaseline,
  listUnseenPluginStoreIds,
  markPluginStoreIdsSeen,
  pluginStoreNoticeLabel,
  summarizePluginStoreNotice,
} from "./pluginStoreNotice";

afterEach(() => {
  localStorage.removeItem(PLUGIN_STORE_SEEN_IDS_KEY);
  localStorage.removeItem(PLUGIN_STORE_SEEN_UPDATE_IDS_KEY);
});

describe("pluginStoreNotice", () => {
  it("first baseline seeds without treating catalog as new", () => {
    const s = summarizePluginStoreNotice({
      catalogIds: ["a", "b"],
      updateIds: [],
    });
    expect(s.newCount).toBe(0);
    expect(s.label).toBeNull();
  });

  it("counts ids not in seen as new", () => {
    ensurePluginStoreSeenBaseline(["a"]);
    expect(countNewPluginStoreIds(["a", "b"], ensurePluginStoreSeenBaseline(["a"]))).toBe(1);
    const s = summarizePluginStoreNotice({ catalogIds: ["a", "b"], updateIds: ["a", "b"] });
    expect(s.newCount).toBe(1);
    expect(s.updateCount).toBe(2);
    expect(s.label).toContain("可更新");
    expect(s.label).toContain("上新");
  });

  it("mark seen clears both new and update notices", () => {
    ensurePluginStoreSeenBaseline(["a"]);
    markPluginStoreIdsSeen(["a", "b"], ["a"]);
    const s = summarizePluginStoreNotice({ catalogIds: ["a", "b"], updateIds: ["a"] });
    expect(s.newCount).toBe(0);
    expect(s.updateCount).toBe(0);
    expect(pluginStoreNoticeLabel(s)).toBeNull();
  });

  it("listUnseen returns empty without baseline and unseen after baseline", () => {
    expect(listUnseenPluginStoreIds(["a", "b"])).toEqual([]);
    ensurePluginStoreSeenBaseline(["a"]);
    expect(listUnseenPluginStoreIds(["a", "b"])).toEqual(["b"]);
  });

  it("empty catalog does not persist a baseline that would mark whole store as new", () => {
    ensurePluginStoreSeenBaseline([]);
    expect(localStorage.getItem(PLUGIN_STORE_SEEN_IDS_KEY)).toBeNull();
    expect(listUnseenPluginStoreIds(["a", "b"])).toEqual([]);
    const s = summarizePluginStoreNotice({ catalogIds: ["a", "b"], updateIds: ["a"] });
    expect(s.newCount).toBe(0);
    expect(s.updateCount).toBe(1);
  });

  it("update navigation counts actionable, installed, unlocked plugins independently of store seen state", () => {
    const official = [
      { package: "one", plugin_ids: [], pip_installed: true, has_update: true, can_update: true },
      { package: "locked", plugin_ids: [], pip_installed: true, has_update: true, can_update: true, locked: true },
      { package: "uninstalled", plugin_ids: [], pip_installed: false, has_update: true, can_update: true },
    ];
    const community = [
      { plugin_id: "two", name: "two", local_installed: true, has_update: true, can_update: true },
      { plugin_id: "restricted", name: "restricted", local_installed: true, has_update: true, can_update: false },
    ];
    markPluginStoreIdsSeen(["official:one", "community:two"], ["official:one", "community:two"]);
    expect(countAvailablePluginUpdates(official, community)).toBe(2);
    expect(countAvailablePluginUpdates([{ ...official[0], has_update: false }], community)).toBe(1);
    expect(countAvailablePluginUpdates([{ ...official[0], has_update: false }], [{ ...community[0], has_update: false }])).toBe(0);
  });

  it("legacy empty-array baseline is treated as missing", () => {
    localStorage.setItem(PLUGIN_STORE_SEEN_IDS_KEY, "[]");
    expect(listUnseenPluginStoreIds(["a", "b"])).toEqual([]);
    const s = summarizePluginStoreNotice({ catalogIds: ["a", "b"], updateIds: [] });
    expect(s.newCount).toBe(0);
    expect(s.label).toBeNull();
  });
});
