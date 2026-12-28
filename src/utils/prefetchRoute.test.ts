import { describe, it, expect, vi } from "vitest";
import { prefetchRouteChunk } from "./prefetchRoute";

const loaded = vi.hoisted(() => ({ sticker: vi.fn(), learning: vi.fn(), memory: vi.fn(), people: vi.fn(), timeline: vi.fn() }));
vi.mock("@/pages/ai/AiLayout", () => ({ default: () => null }));
vi.mock("@/pages/ai/AiStickerLabelsPage", () => {
  loaded.sticker();
  return { default: () => null };
});
vi.mock("@/pages/ai/AiGrowthWorkspace", () => ({ default: () => null }));
vi.mock("@/pages/ai/governance/GovernanceStyleTab", () => {
  loaded.learning();
  return { default: () => null };
});
vi.mock("@/pages/ai/governance/GovernanceMemoryTab", () => {
  loaded.memory();
  return { default: () => null };
});

vi.mock("@/pages/ai/governance/GovernancePeopleTab", () => {
  loaded.people();
  return { default: () => null };
});
vi.mock("@/pages/ai/governance/MemoryTimelineTab", () => {
  loaded.timeline();
  return { default: () => null };
});

describe("AI route preloading", () => {
  it("warms the sticker page on intent, including a link with an anchor", async () => {
    prefetchRouteChunk("/ai/sticker-labels#labels");
    await vi.waitFor(() => expect(loaded.sticker).toHaveBeenCalledTimes(1));
    prefetchRouteChunk("/ai/sticker-labels");
    expect(loaded.sticker).toHaveBeenCalledTimes(1);
  });

  it("warms the initially visible panel, not the other workspace", async () => {
    prefetchRouteChunk("/ai/learning?bot=10001");
    await vi.waitFor(() => expect(loaded.learning).toHaveBeenCalledTimes(1));
    expect(loaded.memory).not.toHaveBeenCalled();
    prefetchRouteChunk("/ai/memory");
    await vi.waitFor(() => expect(loaded.memory).toHaveBeenCalledTimes(1));
  });
  it("preloads distinct memory views rather than treating all queries as the same chunk", async () => {
    prefetchRouteChunk("/ai/memory?view=people");
    await vi.waitFor(() => expect(loaded.people).toHaveBeenCalledTimes(1));
    expect(loaded.timeline).not.toHaveBeenCalled();
    prefetchRouteChunk("/ai/memory?view=timeline");
    await vi.waitFor(() => expect(loaded.timeline).toHaveBeenCalledTimes(1));
  });
});

const warmed = vi.hoisted(() => vi.fn());
vi.mock("@/pages/RepeaterPage", () => { warmed("repeater"); return {}; });
vi.mock("@/pages/SettingsPage", () => { warmed("settings"); return {}; });
vi.mock("@/pages/BlacklistPage", () => { warmed("blacklist"); return {}; });
vi.mock("@/pages/InboundFilterPage", () => { warmed("inbound-filter"); return {}; });

it.each(["repeater", "settings", "blacklist", "inbound-filter"])("warms /%s", async (route) => {
  prefetchRouteChunk(`/${route}/?tab=1#anchor`);
  await vi.waitFor(() => expect(warmed).toHaveBeenCalledWith(route));
});
