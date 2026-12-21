// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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
  expect(get.mock.calls.filter(([path]) => path === "/repeater-metrics")).toHaveLength(1);
  expect(get.mock.calls.some(([path]) => path === "/repeater-metrics/trace")).toBe(false);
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

it("处理与主动等待分别按 P95 排序，刻度互不影响", async () => {
  get.mockResolvedValue({ counters: {}, timings: {}, lanes: {}, recent: [], latency: {
    total: { count: 91, p50: 4277, p95: 6340, p99: 7028 },
    db_find: { count: 84, p50: 16, p95: 268, p99: 375 },
    typing: { count: 91, p50: 3052, p95: 5036, p99: 5229 },
    protocol: { count: 91, p50: 242, p95: 545, p99: 765 },
    scrub: { count: 0, p50: 0, p95: 0, p99: 0 },
  } });
  openPage();
  const recent = await screen.findByRole("heading", { name: /最近复读/ });
  const region = screen.getByRole("region", { name: "首段延迟排行" });
  expect(recent.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(region).getByText(/首段总延迟/)).toBeTruthy();
  const handling = within(region).getByRole("region", { name: "处理与排队" });
  const wait = within(region).getByRole("region", { name: "主动等待" });
  const rows = within(handling).getAllByRole("listitem");
  expect(rows).toHaveLength(2);
  expect(rows[0].textContent).toContain("协议调用");
  expect(rows[1].textContent).toContain("语料检索");
  expect(handling.querySelector(".repeater-latency__axis")?.textContent).toContain("900 ms");
  expect(within(handling).queryByText("模拟打字")).toBeNull();
  expect(within(wait).getByText("模拟打字")).toBeTruthy();
  expect(within(wait).getByText("5.04 秒")).toBeTruthy();
  expect(wait.querySelector(".repeater-latency__axis")?.textContent).toContain("6 秒");
});

it("用排序条展示未接话原因，以占用率展示派发通道，同时保留明细", async () => {
  get.mockResolvedValue({
    day_key: "2026-12-21", recent: [], latency: {},
    counters: { reply_skip_recent: 7, bundle_stage_db_miss: 21, reply_skip_text: 2 },
    timings: { bundle_ms_p50: 10, bundle_ms_p95: 25 },
    lanes: { chat: { in_use: 1, limit: 4, attempts: 9, wait_ms: 1200, timeouts: 0 } },
  });
  openPage();
  const today = await screen.findByRole("region", { name: "今日统计" });
  expect(within(today).getByText("未找到语料").compareDocumentPosition(within(today).getByText("近期重复")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(today).getByText("25 ms")).toBeTruthy();
  const lanes = screen.getByRole("region", { name: "派发通道" });
  expect(within(lanes).getByText("1 / 4")).toBeTruthy();
  await userEvent.click(within(lanes).getByText("等待与占用明细"));
  expect(within(lanes).getByText("1.2 s")).toBeTruthy();
});
