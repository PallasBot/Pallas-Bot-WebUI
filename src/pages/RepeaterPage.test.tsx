// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import RepeaterPage from "./RepeaterPage";

const get = vi.hoisted(() => vi.fn());
const instances = vi.hoisted(() => vi.fn());
vi.mock("@/api/fullConsole", () => ({
  fetchInstances: instances,
  fetchGroupList: async () => ({ groups: [{ group_id: 222, group_name: "测试群" }] }),
}));
vi.mock("@/hooks/useBotFavorites", () => ({ useBotFavorites: () => ({ favorites: new Set() }) }));
vi.mock("@/api/consoleOpenapiClient", () => ({ consoleOpenapiGet: get }));
vi.mock("@/components/PluginConfigWorkspace", () => ({
  default: ({ pluginName }: { pluginName: string }) => <div>{pluginName} 表单</div>,
}));

function openPage(tab = "overview") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[`/repeater?tab=${tab}`]}><RepeaterPage /></MemoryRouter>
  </QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  get.mockReset();
});

it("按群消息计算入队比例，缺失值不当零", async () => {
  get.mockResolvedValueOnce({ group_messages: 80, day_key: "2026-12-20", counters: { learn_enqueued: 42 }, timings: {}, lanes: {},
    latency: { total: { count: 1, p50: 123, p95: 123, p99: 123 } },
    recent: [{ group_id: 222, bot_id: 111, message_id: -33, at: 100, total_ms: 123, outcome: "sent",
      steps: [{ stage: "typing", ms: 100, end_ms: 123 }] }],
  });
  get.mockResolvedValue({ stages: { learn: "enqueued" } });
  openPage();
  expect(await screen.findByText("52.5%")).toBeTruthy();
  expect(screen.queryByText("0%")).toBeNull();
  expect(get).toHaveBeenCalledTimes(1);
  await userEvent.click(screen.getByText(/消息 -33/));
  expect(await screen.findByText("已入队")).toBeTruthy();
  expect(get).toHaveBeenCalledWith("/repeater-metrics/trace", { params: { bot_id: "111", group_id: "222", message_id: "-33" } });
  expect(screen.getByText(/模拟打字/)).toBeTruthy();
  const filter = screen.getByRole("combobox", { name: "筛选复读结果" });
  await userEvent.click(filter);
  await userEvent.click(await screen.findByRole("option", { name: "未命中" }));
  expect(screen.queryByText(/消息 -33/)).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "清除筛选" }));
  expect(screen.getByText(/消息 -33/)).toBeTruthy();
  await userEvent.click(screen.getByText("复读配置"));
  expect(await screen.findByText("repeater 表单")).toBeTruthy();
});

it("选择 Bot 和群后保留负消息 ID，换 Bot 清除群和结果", async () => {
  instances.mockResolvedValue({ nonebot_bots: [{ self_id: "111" }, { self_id: "333" }] });
  get.mockResolvedValueOnce({ counters: {}, timings: {}, lanes: {} });
  get.mockResolvedValue({ stages: { learn: "enqueued" } });
  openPage("trace");
  const enter = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  await userEvent.click(await screen.findByRole("combobox", { name: "Bot 账号" }));
  await userEvent.click(await screen.findByRole("option", { name: /111/ }));
  await userEvent.click(screen.getByLabelText("群聊"));
  await userEvent.click(await screen.findByRole("option", { name: /测试群/ }));
  enter("消息 ID", "-33");
  fireEvent.click(screen.getByRole("button", { name: "查询" }));
  expect(await screen.findByText("已入队")).toBeTruthy();
  expect(get).toHaveBeenCalledWith("/repeater-metrics/trace", { params: { bot_id: "111", group_id: "222", message_id: "-33" } });
  await userEvent.click(screen.getByLabelText("Bot 账号"));
  await userEvent.click(await screen.findByRole("option", { name: /333/ }));
  expect(screen.getByLabelText("群聊").textContent).not.toContain("测试群");
  expect(screen.queryByText("已入队")).toBeNull();
});
