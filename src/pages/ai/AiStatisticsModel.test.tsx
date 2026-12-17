// @vitest-environment jsdom
import type { ReactNode } from "react";
import { renderHook, waitFor, act, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { todayIso, addDaysIso } from "@/utils/aiTaskStats";
import useAiStatisticsModel from "./useAiStatisticsModel";

const api = vi.hoisted(() => ({ stats: vi.fn(), knowledge: vi.fn() }));
vi.mock("@/api/fullConsole", () => ({ fetchLlmTaskStats: api.stats, fetchConversationKernelKnowledgeSources: api.knowledge }));
vi.mock("@/components/ai/AiObservationChromeContext", () => ({ useRegisterAiObservationChrome: vi.fn() }));

afterEach(() => { cleanup(); sessionStorage.clear(); vi.clearAllMocks(); });

function setup(view: "overview" | "usage") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    <QueryClientProvider client={qc}><MemoryRouter>{children}</MemoryRouter></QueryClientProvider>;
  return renderHook(() => useAiStatisticsModel({ view }), { wrapper });
}

function fixture(rows: unknown[]) {
  return { bot: {}, ai: {}, ai_reachable: true, history: { rows } };
}

it("returns a real zero for a day with records, separates a day with no records and keeps fixed periods", async () => {
  const today = todayIso();
  api.stats.mockResolvedValue(fixture([
    { date: today, ai: { tokens: { total_tokens: 0, prompt_tokens: 0, completion_tokens: 0 } } },
    { date: addDaysIso(today, -1), ai: { tokens: { total_tokens: 15, prompt_tokens: 10, completion_tokens: 5 } } },
  ]));
  const { result } = setup("overview");
  await waitFor(() => expect(result.current.taskStatsQ.isSuccess).toBe(true));
  expect(result.current.selectedRange.totalTokens).toBe(0);
  expect(result.current.hasRangeRecords).toBe(true);
  expect(result.current.range7.totalTokens).toBe(15);
  expect(api.knowledge).not.toHaveBeenCalled();
});

it("only queries knowledge inventory when retrieval is the selected view", async () => {
  api.stats.mockResolvedValue(fixture([]));
  api.knowledge.mockResolvedValue({ items: [] });
  const { result } = setup("usage");
  await waitFor(() => expect(result.current.taskStatsQ.isSuccess).toBe(true));
  expect(result.current.hasRangeRecords).toBe(false);
  expect(api.knowledge).not.toHaveBeenCalled();
  act(() => result.current.onTabChange("rag"));
  await waitFor(() => expect(api.knowledge).toHaveBeenCalledTimes(1));
  act(() => result.current.onTabChange("cost"));
  expect(api.stats).toHaveBeenCalledTimes(1);
});
