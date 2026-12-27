// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import InboundFilterPage from "./InboundFilterPage";

const api = vi.hoisted(() => ({ bot: vi.fn(), group: vi.fn(), global: vi.fn(), groupList: vi.fn(async (id: number) => ({ groups: [{ group_id: 123456, group_name: id === 123456 ? "星海群" : "另一群" }] })) }));
vi.mock("@/api/consoleOpenapiClient", async original => ({ ...await original<typeof import("@/api/consoleOpenapiClient")>(), consoleOpenapiGet: vi.fn(async () => []) }));
vi.mock("@/api/http", () => ({ axiosErrorDetail: () => "", http: { get: vi.fn(), put: vi.fn() } }));
vi.mock("@/api/fullConsole", () => ({
  fetchBotConfigs: async () => [{ account: 123456 }, { account: 987654 }],
  fetchInstances: async () => ({ nonebot_bots: [{ self_id: "123456", online: true }, { self_id: "333333", online: true }], db_bot_configs: [], bot_profiles: { 123456: { nickname: "牛牛" }, 333333: { nickname: "另一只" } } }),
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
afterEach(() => { cleanup(); vi.clearAllMocks(); });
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

it("uses real names, keeps offline IDs, and requests one group list at a time", async () => {
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><InboundFilterPage /></QueryClientProvider></MemoryRouter>);
  await userEvent.click(screen.getByRole("tab", { name: "群词表" }));
  await waitFor(() => expect(api.groupList).toHaveBeenCalledWith(123456));
  fireEvent.click(screen.getByRole("combobox", { name: "选择群" }));
  expect(await screen.findByRole("option", { name: "星海群（123456）" })).toBeTruthy();
  expect(screen.getByRole("option", { name: "987654" })).toBeTruthy();
  expect(api.groupList).toHaveBeenCalledTimes(1);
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
