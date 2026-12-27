// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
afterEach(cleanup);

it("keeps equal Bot and group IDs isolated and saves only the selected word list", async () => {
  api.bot.mockResolvedValue({ message_scrub_extra: ["new"] });
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
    <InboundFilterPage />
  </QueryClientProvider></MemoryRouter>);
  const bot = await screen.findByDisplayValue("bot");
  await screen.findByDisplayValue("group");
  fireEvent.change(bot, { target: { value: " new \nnew" } });
  fireEvent.click(screen.getByRole("button", { name: "保存 Bot 屏蔽词" }));
  await waitFor(() => expect(api.bot).toHaveBeenCalledWith(123456, { message_scrub_extra: ["new"] }));
  expect(api.group).not.toHaveBeenCalled();
  expect(screen.getByDisplayValue("group")).toBeTruthy();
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
