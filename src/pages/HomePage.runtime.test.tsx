// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import HomePage from "./HomePage";
import type { BotRow, HomeOverviewData } from "@/api/pallasTypes";
import { fetchPluginRunStats } from "@/api/fullConsole";

const api = vi.hoisted(() => ({
  favorites: vi.fn(),
  community: vi.fn(async () => ({})),
  runtime: vi.fn(),
  overview: vi.fn(),
  system: vi.fn(),
  update: vi.fn(async () => ({})),
}));
vi.mock("@/api/fullConsole", () => ({
  fetchSystemRuntime: api.runtime,
  fetchHomeOverview: api.overview,
  fetchSystem: api.system,
  fetchCommunityStats: api.community,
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
  useBotFavorites: () => {
    api.favorites();
    return { favorites: new Set<number>(), toggleFavorite: vi.fn() };
  },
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
    const renders = api.favorites.mock.calls.length;
    const first = api.runtime.mock.calls.length;
    await waitFor(() => expect(view.container.querySelector(".home-sys-card__value")?.textContent).toMatch(/^67/), { timeout: 4500 });
    expect(api.runtime.mock.calls.length).toBeGreaterThan(first);
    expect(api.favorites).toHaveBeenCalledTimes(renders);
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

  it("refreshes the independent cards together on manual refresh", async () => {
    api.overview.mockResolvedValue(overview);
    api.runtime.mockResolvedValueOnce({ cpu_percent: 12 }).mockResolvedValue({ cpu_percent: 34 });
    api.community.mockResolvedValueOnce({ deployments_online: 42 }).mockResolvedValue({ deployments_online: 43 });
    const view = mount();
    await screen.findByText("42");
    await waitFor(() => expect(view.container.querySelector(".home-sys-card__value")?.textContent).toMatch(/^12/));
    fireEvent.click(screen.getByRole("button", { name: "刷新账号信息与头像" }));
    await screen.findByText("43");
    await waitFor(() => expect(view.container.querySelector(".home-sys-card__value")?.textContent).toMatch(/^34/));
    expect(api.runtime).toHaveBeenCalledTimes(2);
    expect(api.update).toHaveBeenCalledTimes(2);
    expect(api.overview).toHaveBeenLastCalledWith({ bypassCache: true });
  });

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

it("displays measured Bot resources inside comparable system fills and keeps both uptimes", async () => {
  api.overview.mockResolvedValue(overview);
  api.runtime.mockResolvedValue({
    sampled_at: 7200, docker: null, boot_time: 3600,
    memory: { total: 1024 ** 3, used: 512 * 1024 ** 2, percent: 50 },
    disk: { total: 1024 ** 3, used: 768 * 1024 ** 2, percent: 75 },
    bot: { started_at: 7140, memory_uss: 128 * 1024 ** 2, disk: {
      bytes: 192 * 1024 ** 2, allocated: true, same_disk: true, complete: true,
    } },
  });
  api.system.mockResolvedValue(system);
  const view = mount();
  expect((await screen.findByText(/Bot 独占/)).textContent).toMatch(/128.*MB/);
  expect(screen.getByText(/Bot 数据/).textContent).toMatch(/192.*MB/);
  expect(screen.getByText(/Bot 运行/).textContent).toMatch(/1 分钟/);
  expect(screen.getByText("系统运行时长")).toBeTruthy();
  const fills = Array.from(view.container.querySelectorAll<HTMLElement>(".home-sys-card__bot-fill"));
  expect(fills.map(fill => fill.style.width)).toEqual(["25%", "25%"]);
  expect(screen.getByText("API 调用 / 插件执行")).toBeTruthy();
});

it.each([
  { docker: null, disk: { allocated: false, same_disk: true, complete: true }, detail: "文件大小" },
  { docker: null, disk: { allocated: true, same_disk: false, complete: false }, detail: "部分" },
  { docker: { memory_percent: 50, memory_limit: 1024, memory_used: 512 }, disk: { allocated: true, same_disk: true, complete: true }, detail: "" },
])("does not stack noncomparable Bot samples, $detail $docker", async ({ docker, disk, detail }) => {
  api.overview.mockResolvedValue(overview);
  api.runtime.mockResolvedValue({
    sampled_at: 7200, docker,
    memory: { total: 1024, used: 512, percent: 50 }, disk: { total: 1024, used: 512, percent: 50 },
    bot: { memory_uss: 999, disk: { ...disk, bytes: 256 } },
  });
  api.system.mockResolvedValue(system);
  const view = mount();
  expect((await screen.findByText(/Bot 独占/)).textContent).toMatch(/999 B/);
  expect(screen.getByText(/Bot 数据/).textContent).toContain(detail);
  expect(view.container.querySelector(".home-sys-card__bot-fill")).toBeNull();
});

it("keeps older runtime responses usable without inventing Bot usage", async () => {
  api.overview.mockResolvedValue(overview);
  api.runtime.mockResolvedValue({ docker: null, boot_time: 1, memory: { percent: 50 }, disk: { percent: 70 } });
  api.system.mockResolvedValue(system);
  const view = mount();
  expect((await screen.findByText(/Bot 独占/)).textContent).toContain("—");
  expect(screen.getByText(/Bot 数据/).textContent).toContain("—");
  expect(screen.getByText(/Bot 运行/).textContent).toContain("—");
  expect(view.container.querySelector(".home-sys-card__bot-fill")).toBeNull();
});

it("labels a legacy Docker start as container uptime instead of Bot process uptime", async () => {
  api.overview.mockResolvedValue(overview);
  api.runtime.mockResolvedValue({ sampled_at: 7200, boot_time: 3600, docker: { started_at: 7140, memory_percent: 50 } });
  api.system.mockResolvedValue(system);
  mount();
  expect((await screen.findByText(/容器运行/)).textContent).toMatch(/1 分钟/);
  expect(screen.queryByText(/Bot 运行/)).toBeNull();
  expect(screen.getByText("系统运行时长")).toBeTruthy();
});

it("labels each daily counter for the selected account, including zero", async () => {
  api.overview.mockResolvedValue({
    ...overview,
    instances: { db_bot_configs: [{ account: 10001, admins: [], disabled_plugins: [] }] },
    message_stats: { bots: [
      { self_id: "10002", today_received: 999 },
      { self_id: "10001", today_received: 43, today_sent: 0, today_api_calls: 17 },
    ] },
  });
  api.runtime.mockResolvedValue(null);
  api.system.mockResolvedValue(system);
  mount();
  const metrics = await screen.findByLabelText("账号今日活动");
  expect(Array.from(metrics.querySelectorAll("div"), row => row.textContent))
    .toEqual(["今日接收43", "今日发送0", "今日 API 调用17"]);
});

it.each([true, false])("visualizes only the known connection state without fetching Matcher errors (%s)", async connected => {
  const bot: BotRow = {
    connection_key: "mock:bot", self_id: "10001", adapter: "OneBot V11",
    connected_at_unix: Math.floor(Date.now() / 1000) - 125,
  };
  const bots = connected ? [bot] : [];
  api.overview.mockResolvedValue({
    ...overview, bots, instances: {
      nonebot_bots: bots, pallas_protocol: null,
      db_bot_configs: [{ account: 10001, admins: [], disabled_plugins: [] }],
    },
  });
  api.runtime.mockResolvedValue(null);
  api.system.mockResolvedValue(system);
  mount();
  const pulse = await screen.findByRole("img", {
    name: `Bot 心跳：${connected ? "已连接" : "未连接"}，连接状态示意，非实测心跳`,
  });
  expect(pulse.getAttribute("data-state")).toBe(connected ? "connected" : "offline");
  const beat = pulse.querySelector(".home-acct-pulse__dot");
  expect(Boolean(beat)).toBe(connected);
  if (connected) {
    const path = pulse.querySelector(".home-acct-pulse__trace")?.getAttribute("d");
    expect(beat?.getAttribute("style")).toContain(path);
  } else {
    expect(pulse.querySelector("line")?.getAttribute("x2")).toBe("100%");
  }
  expect(pulse.textContent).toBe("");
  expect(pulse.getAttribute("title")).toContain("连接状态示意");
  expect(screen.queryByText(/Matcher 异常/)).toBeNull();
  expect(Boolean(screen.queryByText("连接时长"))).toBe(connected);
  expect(fetchPluginRunStats).not.toHaveBeenCalled();
});
