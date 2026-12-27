// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import InboundFilterPage from "./InboundFilterPage";

const api = vi.hoisted(() => ({ bot: vi.fn(), group: vi.fn(), global: vi.fn(), groupList: vi.fn(), instances: vi.fn() }));
const defaultInstances = () => ({
  nonebot_bots: [{ self_id: "123456", online: true }, { self_id: "333333", online: true }, { self_id: "999999", online: false }],
  db_bot_configs: [], bot_profiles: { 123456: { nickname: "牛牛" }, 333333: { nickname: "另一只" } },
});
const defaultGroupList = async (id: number) => ({ groups: [
  { group_id: 123456, group_name: "星海群" },
  ...(id === 333333 ? [{ group_id: 222222, group_name: "另一群" }] : []),
] });
vi.mock("@/api/consoleOpenapiClient", async original => ({ ...await original<typeof import("@/api/consoleOpenapiClient")>(), consoleOpenapiGet: vi.fn(async () => []) }));
vi.mock("@/api/http", () => ({ axiosErrorDetail: () => "", http: { get: vi.fn(), put: vi.fn() } }));
vi.mock("@/api/fullConsole", () => ({
  fetchBotConfigs: async () => [{ account: 123456 }, { account: 987654 }, { account: 10000 }],
  fetchInstances: api.instances,
  fetchGroupList: api.groupList,
  fetchPlugins: async () => [],
  fetchGroupConfigs: async () => [{ group_id: 123456 }, { group_id: 987654 }],
  fetchBotConfigById: async () => ({ message_scrub_extra: ["bot"] }),
  fetchGroupConfigById: async () => ({ message_scrub_extra: ["group"] }),
  putBotConfig: api.bot, putGroupConfig: api.group,
}));
vi.mock("@/api/console", () => ({
  fetchPluginConfig: async () => ({
    plugin: "pb_core", module: "pb_core",
    fields: ["scrub_lexicon_extra", "scrub_review_providers", "command_start"].map((name, index) => ({
      name, kind: "str", required: false, description: "", env_key: name.toUpperCase(),
      default: "", current: index === 2 ? "." : index ? "" : "global",
    })),
    field_groups: [{ id: "message_scrub__keywords", area: "message_scrub", title: "关键词", field_names: ["scrub_lexicon_extra", "scrub_review_providers"] }, { id: "command_start", title: "命令前缀", field_names: ["command_start"] }],
  }),
  putPluginConfig: api.global, fetchPluginConfigRawSnapshot: vi.fn(), putPluginConfigRaw: vi.fn(),
}));
beforeEach(() => { api.instances.mockResolvedValue(defaultInstances()); api.groupList.mockImplementation(defaultGroupList); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });
async function selectScope(scope: "Bot" | "群") {
  await userEvent.click(screen.getByRole("tab", { name: scope === "Bot" ? "Bot 词表" : "群词表" }));
  const selector = await screen.findByRole("combobox", { name: "选择" + scope });
  expect(selector.querySelector(scope === "Bot" ? "svg.lucide-bot" : "svg.lucide-users")).toBeTruthy();
  fireEvent.click(selector);
  fireEvent.click(await screen.findByRole("option", { name: scope === "Bot" ? /牛牛.*123456/ : "星海群（123456）" }));
}

it("keeps equal Bot and group IDs isolated and saves only the selected word list", async () => {
  api.bot.mockResolvedValue({ message_scrub_extra: ["new"] });
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
    <InboundFilterPage />
  </QueryClientProvider></MemoryRouter>);
  await selectScope("Bot");
  await screen.findByRole("button", { name: "移除 bot" });
  fireEvent.click(screen.getByRole("button", { name: "移除 bot" }));
  fireEvent.click(screen.getByRole("button", { name: "批量添加" }));
  fireEvent.change(screen.getByRole("textbox", { name: "批量添加词条" }), { target: { value: " new \nNEW" } });
  fireEvent.click(screen.getByRole("button", { name: "添加词条" }));
  expect(await screen.findByRole("button", { name: "移除 new" })).toBeTruthy();
  await selectScope("群");
  expect(await screen.findByRole("button", { name: "移除 group" })).toBeTruthy();
  await userEvent.click(screen.getByRole("tab", { name: "Bot 词表" }));
  expect(screen.getByRole("button", { name: "移除 new" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "保存 Bot 屏蔽词" }));
  await waitFor(() => expect(api.bot).toHaveBeenCalledWith(123456, { message_scrub_extra: ["new"] }));
  expect(api.group).not.toHaveBeenCalled();
});

it("saves a global word change without resetting the remote review chain", async () => {
  api.global.mockResolvedValue({});
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
    <InboundFilterPage />
  </QueryClientProvider></MemoryRouter>);
  expect(screen.queryByDisplayValue(".")).toBeNull();
  fireEvent.change(await screen.findByDisplayValue("global"), { target: { value: "changed" } });
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(api.global).toHaveBeenCalledWith("pb_core", { scrub_lexicon_extra: "changed" }));
});

it("saves a pending single word and preserves the other words", async () => {
  api.bot.mockResolvedValue({ message_scrub_extra: ["bot", "pending"] });
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><InboundFilterPage /></QueryClientProvider></MemoryRouter>);
  await selectScope("Bot");
  const input = await screen.findByRole("textbox", { name: "Bot屏蔽词" });
  fireEvent.change(input, { target: { value: "pending" } });
  expect((screen.getByRole("combobox", { name: "选择Bot" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "保存 Bot 屏蔽词" }));
  await waitFor(() => expect(api.bot).toHaveBeenCalledWith(123456, { message_scrub_extra: ["bot", "pending"] }));
});

it("rejects oversized batch without writing config", async () => {
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><InboundFilterPage /></QueryClientProvider></MemoryRouter>);
  await selectScope("群");
  await screen.findByRole("button", { name: "移除 group" });
  fireEvent.click(screen.getByRole("button", { name: "批量添加" }));
  fireEvent.change(screen.getByRole("textbox", { name: "批量添加词条" }), { target: { value: "长".repeat(65) } });
  expect(screen.getByRole("alert").textContent).toContain("超出限制");
  expect((screen.getByRole("button", { name: "保存 群 屏蔽词" }) as HTMLButtonElement).disabled).toBe(true);
  expect(api.group).not.toHaveBeenCalled();
});

it("shows known Bot names before bare IDs and does not fetch groups on the Bot tab", async () => {
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><InboundFilterPage /></QueryClientProvider></MemoryRouter>);
  await userEvent.click(screen.getByRole("tab", { name: "Bot 词表" }));
  fireEvent.click(screen.getByRole("combobox", { name: "选择Bot" }));
  await screen.findByRole("option", { name: /牛牛.*123456/ });
  const options = screen.getAllByRole("option");
  expect(options.slice(0, 2).map(option => option.textContent)).toEqual(expect.arrayContaining([expect.stringMatching(/牛牛.*123456/), expect.stringMatching(/另一只.*333333/)]));
  expect(options[2].textContent).toBe("10000");
  expect(api.groupList).not.toHaveBeenCalled();
});

it("unifies named groups from every connected Bot, deduplicates, and keeps configured offline IDs", async () => {
  const client = new QueryClient();
  client.setQueryData(["group-list", "888888"], { groups: [{ group_id: 987654, group_name: "离线群" }] });
  render(<MemoryRouter><QueryClientProvider client={client}><InboundFilterPage /></QueryClientProvider></MemoryRouter>);
  await userEvent.click(screen.getByRole("tab", { name: "群词表" }));
  expect(screen.queryByRole("combobox", { name: "群名单来源 Bot" })).toBeNull();
  fireEvent.click(screen.getByRole("combobox", { name: "选择群" }));
  expect(await screen.findByRole("option", { name: "星海群（123456）" })).toBeTruthy();
  expect(await screen.findByRole("option", { name: "另一群（222222）" })).toBeTruthy();
  expect(screen.getAllByRole("option", { name: "星海群（123456）" })).toHaveLength(1);
  expect(screen.getByRole("option", { name: "离线群（987654）" })).toBeTruthy();
  expect(api.groupList).toHaveBeenCalledWith(123456);
  expect(api.groupList).toHaveBeenCalledWith(333333);
  expect(api.groupList).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("option", { name: "另一群（222222）" }));
  await screen.findByRole("button", { name: "移除 group" });
  expect(api.groupList).toHaveBeenCalledTimes(2);
});

it("bounds group lookups, reuses cached lists, and permits manual group numbers during loading", async () => {
  const client = new QueryClient();
  const ids = Array.from({ length: 52 }, (_, i) => 700000 + i);
  api.instances.mockResolvedValue({ ...defaultInstances(), nonebot_bots: ids.map(id => ({ self_id: String(id), online: true })) });
  client.setQueryData(["group-list", String(ids[0])], { groups: [{ group_id: 87654321, group_name: "缓存群" }] });
  let active = 0;
  let maxActive = 0;
  api.groupList.mockImplementation(async () => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    await new Promise(resolve => setTimeout(resolve, 20));
    active -= 1;
    return { groups: [] };
  });
  render(<MemoryRouter><QueryClientProvider client={client}><InboundFilterPage /></QueryClientProvider></MemoryRouter>);
  await userEvent.click(screen.getByRole("tab", { name: "群词表" }));
  fireEvent.click(screen.getByRole("combobox", { name: "选择群" }));
  expect(await screen.findByRole("option", { name: "缓存群（87654321）" })).toBeTruthy();
  const search = screen.getByPlaceholderText("搜索群名或输入群号");
  await userEvent.type(search, "1234567890{Enter}");
  await screen.findByRole("button", { name: "移除 group" });
  await waitFor(() => expect(api.groupList).toHaveBeenCalledTimes(51));
  await waitFor(() => expect(active).toBe(0));
  expect(maxActive).toBeLessThanOrEqual(4);
  expect(api.groupList).not.toHaveBeenCalledWith(ids[0]);
});

it("keeps manually entered and successfully loaded groups when one Bot's directory fails", async () => {
  api.groupList.mockImplementation(async (id: number) => id === 333333 ? { groups: [], error: "unavailable" } : defaultGroupList(id));
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><InboundFilterPage /></QueryClientProvider></MemoryRouter>);
  await userEvent.click(screen.getByRole("tab", { name: "群词表" }));
  await screen.findByText("部分群名单未完整载入，可按群号选择");
  fireEvent.click(screen.getByRole("combobox", { name: "选择群" }));
  expect(await screen.findByRole("option", { name: "星海群（123456）" })).toBeTruthy();
  expect(screen.getByRole("option", { name: "987654" })).toBeTruthy();
  await userEvent.type(screen.getByPlaceholderText("搜索群名或输入群号"), "1234567890{Enter}");
  expect(await screen.findByRole("button", { name: "移除 group" })).toBeTruthy();
});

it("keeps the base settings form free of scrub fields and routes global search to the dedicated page", async () => {
  const { default: SettingsPage } = await import("./SettingsPage");
  const { commonConfigLegacyRedirectPath } = await import("@/utils/commonConfigRedirects");
  expect(commonConfigLegacyRedirectPath("message_scrub")).toBe("/inbound-filter");
  const { configDestination, searchConfigFields } = await import("@/config/globalSearch");
  const field = { scope: "core", source: "pb_core", source_label: "基础配置", name: "scrub_lexicon_extra",
    label: "本地词表", description: "", env_key: "PALLAS_SCRUB_LEXICON_EXTRA", group: "消息审查", surface: "" };
  expect(configDestination(field)).toBe("/inbound-filter?field=scrub_lexicon_extra");
  expect(searchConfigFields({ fields: [field], complete: true }, "本地词表", "pb_core")[0]?.location).toBe("入站过滤 › 全局配置");
  render(<MemoryRouter initialEntries={["/settings?section=all"]}><QueryClientProvider client={new QueryClient()}><SettingsPage /></QueryClientProvider></MemoryRouter>);
  expect(await screen.findByDisplayValue(".")).toBeTruthy();
  expect(screen.queryByDisplayValue("global")).toBeNull();
  fireEvent.click(screen.getByRole("combobox", { name: "切换配置分区" }));
  expect(screen.queryByRole("option", { name: "消息审查" })).toBeNull();
});
