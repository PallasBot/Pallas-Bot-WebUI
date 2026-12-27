// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import InboundFilterPage from "./InboundFilterPage";

const api = vi.hoisted(() => ({ bot: vi.fn(), group: vi.fn(), global: vi.fn() }));
vi.mock("@/api/http", () => ({ axiosErrorDetail: () => "", http: { get: vi.fn(), put: vi.fn() } }));
vi.mock("@/api/fullConsole", () => ({
  fetchBotConfigs: async () => [{ account: 123456 }],
  fetchGroupConfigs: async () => [{ group_id: 123456 }],
  fetchBotConfigById: async () => ({ message_scrub_extra: ["bot"] }),
  fetchGroupConfigById: async () => ({ message_scrub_extra: ["group"] }),
  putBotConfig: api.bot, putGroupConfig: api.group,
}));
vi.mock("@/api/console", () => ({
  fetchCommonConfig: async () => ({
    plugin: "message_scrub", module: "message_scrub",
    fields: ["scrub_lexicon_extra", "scrub_review_providers"].map((name, index) => ({
      name, kind: "str", required: false, description: "", env_key: name.toUpperCase(),
      default: "", current: index ? "" : "global",
    })),
    field_groups: [{ id: "keywords", title: "关键词", field_names: ["scrub_lexicon_extra", "scrub_review_providers"] }],
  }),
  putCommonConfig: api.global, fetchCommonConfigRaw: vi.fn(), putCommonConfigRaw: vi.fn(),
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
async function selectScope(scope: "Bot" | "群") {
  await userEvent.click(screen.getByRole("tab", { name: scope === "Bot" ? "Bot 词表" : "群词表" }));
  const selector = await screen.findByRole("combobox", { name: "选择" + scope });
  expect(selector.querySelector(scope === "Bot" ? "svg.lucide-bot" : "svg.lucide-users")).toBeTruthy();
  fireEvent.click(selector);
  fireEvent.click(await screen.findByRole("option", { name: "123456" }));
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
  fireEvent.change(await screen.findByDisplayValue("global"), { target: { value: "changed" } });
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(api.global).toHaveBeenCalledWith("message_scrub", { scrub_lexicon_extra: "changed" }));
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
