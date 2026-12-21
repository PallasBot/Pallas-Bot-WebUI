// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import HomePage from "./HomePage";
import type { HomeOverviewData } from "@/api/pallasTypes";

const api = vi.hoisted(() => ({
  runtime: vi.fn(),
  overview: vi.fn(),
  system: vi.fn(),
  update: vi.fn(async () => ({})),
}));
vi.mock("@/api/fullConsole", () => ({
  fetchSystemRuntime: api.runtime,
  fetchHomeOverview: api.overview,
  fetchSystem: api.system,
  fetchCommunityStats: vi.fn(async () => ({})),
  fetchFriendList: vi.fn(),
  fetchGroupList: vi.fn(),
  fetchMessageStats: vi.fn(async () => null),
  fetchPluginRunStats: vi.fn(),
  fetchRequestOverview: vi.fn(),
  fetchUpdateCheckAll: api.update,
  fetchWebuiAutoUpdateStatus: vi.fn(async () => ({})),
  peekHomeOverviewCache: () => null,
  peekInstancesCache: () => null,
  peekPluginsCache: () => null,
}));
vi.mock("@/hooks/useBotFavorites", () => ({
  useBotFavorites: () => ({ favorites: new Set<number>(), toggleFavorite: vi.fn() }),
}));

const system = {
  nonebot2_driver: { host: "localhost", port: 8088 },
  superuser_count: 0, server_time: 1, plugin_count: 0, bot_count: 0, console: {},
  runtime: { cpu_percent: 1, cpu_per_core: [1], docker: null, gpu: { available: true, devices: [{ index: 0, name: "Test GPU", memory_total: 1024, memory_used: 512, memory_free: 512, utilization_gpu: 30, utilization_memory: 50, temperature: 40 }] } },
};
const overview: HomeOverviewData = {
  health: null, system, bots: [], instances: null, plugins: [], message_stats: null,
  plugin_run_stats: null, community_stats: null,
};
vi.stubGlobal("__WEBUI_VERSION__", "1.0.1");
afterAll(() => vi.unstubAllGlobals());
const clients: QueryClient[] = [];
afterEach(() => {
  cleanup();
  clients.splice(0).forEach(client => client.clear());
  vi.resetAllMocks();
});
function mount(health?: { pallas_bot: string }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  if (health) client.setQueryData(["health"], health);
  return render(<QueryClientProvider client={client}><MemoryRouter><HomePage /></MemoryRouter></QueryClientProvider>);
}

it.each(["release", "development"])("shows the loaded %s build and keeps the full commit in details", async channel => {
  const commit = "abc1234".padEnd(40, "0");
  vi.stubGlobal("__WEBUI_BUILD__", {
    channel, commit, version: channel === "release" ? "v1.0.1" : "1.0.1-dev+abc1234",
    build_time: "2026-12-01T00:00:00Z",
  });
  api.overview.mockResolvedValue({ ...overview, health: { console: { version: "v1.0.2" } } });
  api.runtime.mockResolvedValue(null);
  api.system.mockResolvedValue(system);
  try {
    mount();
    const button = await screen.findByRole("button", { name: /^控制台资源：/ });
    expect(button.textContent).toBe(channel === "release" ? "v1.0.1正式" : "v1.0.1abc1234 · 开发");
    button.click();
    expect(await screen.findByText(commit)).toBeTruthy();
    expect(await screen.findByText(/服务器资源已变化/)).toBeTruthy();
  } finally {
    vi.stubGlobal("__WEBUI_BUILD__", undefined);
  }
});

describe("dashboard independent performance sampling", () => {
  it("shows CPU before a delayed overview, refreshes only runtime, then stops on unmount", async () => {
    let finishOverview!: (data: HomeOverviewData) => void;
    api.overview.mockImplementation(() => new Promise<HomeOverviewData>(resolve => { finishOverview = resolve; }));
    api.runtime.mockResolvedValueOnce({ cpu_percent: 23, cpu_per_core: [23], docker: null })
      .mockResolvedValue({ cpu_percent: 67, cpu_per_core: [67], docker: null });
    const view = mount();
    await waitFor(() => expect(view.container.querySelector(".home-sys-card__value")?.textContent).toMatch(/^23/));
    expect(screen.getByText("Bot 账号")).toBeTruthy();
    expect(api.system).not.toHaveBeenCalled();
    expect(api.overview).toHaveBeenCalledTimes(1);
    const first = api.runtime.mock.calls.length;
    await waitFor(() => expect(view.container.querySelector(".home-sys-card__value")?.textContent).toMatch(/^67/), { timeout: 4500 });
    expect(api.runtime.mock.calls.length).toBeGreaterThan(first);
    expect(api.overview).toHaveBeenCalledTimes(1);
    expect(api.system).not.toHaveBeenCalled();
    finishOverview(overview);
    await waitFor(() => expect(screen.queryByText("Bot 账号")).toBeNull());
    expect(view.container.querySelector(".home-sys-card__value")?.textContent).toMatch(/^67/);
    expect(screen.getByText("Test GPU")).toBeTruthy();
    view.unmount();
    const count = api.runtime.mock.calls.length;
    await new Promise(resolve => setTimeout(resolve, 3300));
    expect(api.runtime).toHaveBeenCalledTimes(count);
  }, 12_000);

  it("retains the old Bot system data and does not poll a missing endpoint", async () => {
    api.overview.mockResolvedValue(overview);
    api.runtime.mockResolvedValue(null);
    api.system.mockResolvedValue(system);
    const view = mount();
    await waitFor(() => expect(view.container.querySelector(".home-sys-card__value")?.textContent).toMatch(/^1/));
    await new Promise(resolve => setTimeout(resolve, 3300));
    expect(api.runtime).toHaveBeenCalledTimes(1);
  }, 8_000);
});


it("uses the current health startup identity instead of an old checkout tag or commit", async () => {
  api.overview.mockResolvedValue({ ...overview, health: { pallas_bot: "v4.6.1-5-geb871c4" } });
  api.runtime.mockResolvedValue(null);
  api.system.mockResolvedValue(system);
  api.update.mockResolvedValue({ bot: { current_tag: "v4.6.1", current_commit: "eb871c4", dirty: true } });
  mount({ pallas_bot: "v4.7.0-2-g12ef10d" });
  const version = await screen.findByRole("button", { name: /^Pallas-Bot：v4.7.0/ });
  expect(version.textContent).toContain("12ef10");
  expect(version.textContent).not.toMatch(/eb871c|修改/);
});
