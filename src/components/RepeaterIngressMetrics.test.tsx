// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { fetchIngressDispatch } from "@/api/consoleApi";
import { fetchConsoleDailyStats } from "@/api/fullConsole";
import { todayIso } from "@/utils/chartsPageHelpers";
import { addDays, format } from "date-fns";
import { INGRESS_DISPATCH_QUERY_KEY } from "@/hooks/useIngressDispatch";
import ChartsPage from "@/pages/ChartsPage";
import RepeaterIngressMetrics from "./RepeaterIngressMetrics";

vi.mock("@/api/consoleApi", async (original) => ({
  ...await original<typeof import("@/api/consoleApi")>(),
  fetchIngressDispatch: vi.fn(),
  fetchIngressDispatchHistory: vi.fn(async () => ({ points: [] })),
}));
vi.mock("@/api/fullConsole", () => ({
  fetchConsoleDailyStats: vi.fn(async () => ({ rows: [] })),
  fetchInstances: vi.fn(async () => ({})),
}));
vi.mock("@/hooks/useAccountPluginCharts", () => ({
  useAccountPluginCharts: () => ({
    pluginsList: [], chartsBusy: false, scopedPluginPlugins: [], scopedMatcherRunsByPlugin: [],
    refreshChartStats: vi.fn(),
  }),
}));
vi.mock("@/hooks/useBotFavorites", () => ({
  useBotFavorites: () => ({ favorites: [] }),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function newClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

it("moves the dedicated metrics out of the chart dashboard and reuses the same cached query", async () => {
  const api = vi.mocked(fetchIngressDispatch);
  api.mockResolvedValue({
    group_messages: 12,
    hotpath: { repeater_prepare_ms_p95: 12.5 },
    conversation_scheduler: {
      passive_repeater_run_ms_p95: 45,
      passive_repeater_active: 2,
      passive_repeater_pending: 3,
      passive_repeater_active_oldest_ms: 82,
    },
  });
  const router = createMemoryRouter([
    { path: "/charts", element: <ChartsPage /> },
    { path: "/repeater", element: <RepeaterIngressMetrics /> },
  ], { initialEntries: ["/charts"] });
  const queryClient = newClient();
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);

  const board = screen.getByRole("region", { name: "入站调度状态" });
  expect(await within(board).findByText("12")).toBeTruthy();
  expect(within(board).getByText("学习流水线")).toBeTruthy();
  expect(within(board).getByText("入站分发 P95")).toBeTruthy();
  expect(within(board).queryByText("复读准备 P95")).toBeNull();
  expect(within(board).queryByText("复读任务")).toBeNull();
  fireEvent.click(within(board).getByRole("link", { name: "查看复读运行" }));

  const metrics = await screen.findByRole("region", { name: "复读调度" });
  expect(within(metrics).getByText("12.5 ms")).toBeTruthy();
  expect(within(metrics).getByText("45 ms")).toBeTruthy();
  expect(within(metrics).getByText("82 ms")).toBeTruthy();
  expect(within(metrics).getByText("2")).toBeTruthy();
  expect(within(metrics).getByText("等待执行 3")).toBeTruthy();
  expect(api).toHaveBeenCalledTimes(1);
  expect(queryClient.getQueryData(INGRESS_DISPATCH_QUERY_KEY)).toBeTruthy();
});

it("shows a real zero for active work and no sample for unavailable times", async () => {
  vi.mocked(fetchIngressDispatch).mockResolvedValue({
    conversation_scheduler: {
      passive_repeater_active: 0,
      passive_repeater_run_ms_p95: null,
      passive_repeater_active_oldest_ms: null,
    },
  });
  render(<QueryClientProvider client={newClient()}><RepeaterIngressMetrics /></QueryClientProvider>);
  expect(await screen.findByText("0")).toBeTruthy();
  expect(screen.getAllByText("—")).toHaveLength(3);
  expect(screen.getByText("等待执行 —")).toBeTruthy();
  expect(screen.queryByText("0 ms")).toBeNull();
});

it("distinguishes loading, empty and failed reads", async () => {
  vi.mocked(fetchIngressDispatch).mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("network"));
  const empty = render(<QueryClientProvider client={newClient()}><RepeaterIngressMetrics /></QueryClientProvider>);
  expect(screen.getByRole("status", { name: "加载中" })).toBeTruthy();
  expect(await screen.findByText("暂无复读调度数据")).toBeTruthy();
  empty.unmount();
  render(<QueryClientProvider client={newClient()}><RepeaterIngressMetrics /></QueryClientProvider>);
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "加载失败：暂时无法读取复读调度数据");
  expect(screen.queryByText("暂无复读调度数据")).toBeNull();
});

it("starts the dashboard trend on today and preserves a chosen range after switching account scope", async () => {
  vi.mocked(fetchConsoleDailyStats).mockResolvedValue({ rows: [], start: todayIso(), end: todayIso(), query_start: todayIso(), query_end: todayIso(), live_today: {}, server_date: todayIso() } as Awaited<ReturnType<typeof fetchConsoleDailyStats>>);
  vi.mocked(fetchIngressDispatch).mockResolvedValue({ group_messages: 0 });
  const router = createMemoryRouter([{ path: "/charts", element: <ChartsPage /> }], { initialEntries: ["/charts"] });
  render(<QueryClientProvider client={newClient()}><RouterProvider router={router} /></QueryClientProvider>);
  await waitFor(() => expect(fetchConsoleDailyStats).toHaveBeenLastCalledWith({ start: todayIso(), end: todayIso() }));
  expect(screen.getByRole("button", { name: "今日" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "7天" }));
  const start = format(addDays(new Date(), -6), "yyyy-MM-dd");
  await waitFor(() => expect(fetchConsoleDailyStats).toHaveBeenLastCalledWith({ start, end: todayIso() }));
  await act(async () => { await router.navigate("/charts?self_id=10001"); });
  await waitFor(() => expect(fetchConsoleDailyStats).toHaveBeenLastCalledWith({ start, end: todayIso(), selfId: 10001 }));
  expect(screen.getByRole("button", { name: "7天" }).getAttribute("aria-pressed")).toBe("true");
});
