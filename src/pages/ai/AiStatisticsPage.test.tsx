// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import AiObservationLayout from "./AiObservationLayout";
import AiStatisticsPage from "./AiStatisticsPage";
import { todayIso } from "@/utils/aiTaskStats";

const api = vi.hoisted(() => ({ stats: vi.fn(), knowledge: vi.fn(), scroll: vi.fn() }));
vi.mock("@/api/fullConsole", () => ({ fetchLlmTaskStats: api.stats, fetchConversationKernelKnowledgeSources: api.knowledge }));
vi.mock("@/utils/preserveShellScroll", async (importOriginal) => ({ ...await importOriginal<typeof import("@/utils/preserveShellScroll")>(), writeShellMainScrollTop: api.scroll }));

afterEach(() => { cleanup(); sessionStorage.clear(); vi.clearAllMocks(); });
it("switches the real statistics content from fixed chrome without the old tab context", async () => {
  api.stats.mockResolvedValue({bot:{}, ai:{}, ai_reachable:true, history:{rows:[{date:todayIso(), ai:{tokens:{total_tokens:123,prompt_tokens:100,completion_tokens:23}}}]}});
  api.knowledge.mockResolvedValue({items:[]});
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter initialEntries={["/ai/statistics"]}>
    <Routes><Route path="/ai" element={<AiObservationLayout />}><Route path="statistics" element={<AiStatisticsPage view="usage" />} /></Route></Routes>
  </MemoryRouter></QueryClientProvider>);
  const category = await screen.findByRole("group", {name:"统计分类"});
  await screen.findByRole("region", {name:"用量统计"});
  expect(category.closest(".ai-observation-filter-row")).toBeTruthy();
  expect(category.closest(".page-viewport__body")).toBeNull();
  await user.click(screen.getByRole("button", {name:"用量，返回顶部"}));
  expect(api.scroll).toHaveBeenCalledWith(0);
  await user.click(screen.getByRole("button", {name:"切换统计分类"}));
  await user.click(await screen.findByRole("menuitemradio", {name:"费用"}));
  expect(await screen.findByRole("region", {name:"费用统计"})).toBeTruthy();
  expect(screen.queryByRole("region", {name:"用量统计"})).toBeNull();
});

it("keeps runtime navigation above the scrollable overview filters", async () => {
  api.stats.mockResolvedValue({ bot: {}, ai: {}, ai_reachable: true, history: { rows: [] } });
  api.knowledge.mockResolvedValue({ items: [] });
  render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter initialEntries={["/ai/overview"]}>
    <Routes><Route path="/ai" element={<AiObservationLayout />}><Route path="overview" element={<AiStatisticsPage view="overview" />} /></Route></Routes>
  </MemoryRouter></QueryClientProvider>);
  const range = await screen.findByRole("button", { name: /选择日期范围/ });
  expect(range.closest(".page-viewport__body")).not.toBeNull();
  expect(screen.getByRole("navigation", { name: "运行分区" }).closest(".page-viewport__body")).toBeNull();
});

it("keeps selected-range image usage above today's independent hourly trend", async () => {
  const today = todayIso();
  api.stats.mockResolvedValue({
    bot: {},
    ai: { tokens: { by_hour: { "09": { prompt_tokens: 80, completion_tokens: 20 } } } },
    ai_reachable: true,
    history: { rows: [{ date: today, ai: { images: { ok_count: 1, image_count: 1 } } }] },
  });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={["/ai/statistics"]}>
      <Routes><Route path="/ai" element={<AiObservationLayout />}><Route path="statistics" element={<AiStatisticsPage view="usage" />} /></Route></Routes>
    </MemoryRouter>
  </QueryClientProvider>);

  const imageUsage = await screen.findByText("图片生成用量", { exact: true });
  const live = screen.getByText("今日实时", { exact: true });
  const hourly = screen.getByRole("heading", { name: "小时趋势" });
  expect(imageUsage.compareDocumentPosition(live) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(live.compareDocumentPosition(hourly) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByText(/不随所选区间切换/)).toBeTruthy();
});
