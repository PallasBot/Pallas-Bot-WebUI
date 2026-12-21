// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import AiObservationLayout from "./AiObservationLayout";
import AiTasksPage from "./AiTasksPage";

const api = vi.hoisted(() => ({
  getTurns: vi.fn(),
  getTurn: vi.fn(),
  copyTextToClipboard: vi.fn(),
}));
vi.mock("@/api/chatTurnsApi", () => api);
vi.mock("@/utils/clipboard", () => ({ copyTextToClipboard: api.copyTextToClipboard }));
vi.mock("@/components/ai/AiObservationChromeTools", async (load) => ({
  ...await load<typeof import("@/components/ai/AiObservationChromeTools")>(),
  default: () => null,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderTasks() {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/ai/tasks?tab=turns&bot=10001&group=20001"]}>
        <Routes>
          <Route path="/ai" element={<AiObservationLayout />}>
            <Route path="tasks" element={<AiTasksPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it("opens the timeline, copies the full ID without navigating, refreshes the active view and restores focus", async () => {
  const id = "2e22ea0da16647f88840136785328246";
  const event = { ts: "2026-12-21T01:58:31Z", layer: "decision", stage: "reply_gate",
    decision: "skipped", reason: "noise", metrics: {} };
  api.getTurns.mockResolvedValue({ total: 1, truncated: true, items: [{ turn_id: id, state: "skip",
    event_count: 1, updated_at: event.ts, last_event: event }] });
  api.getTurn.mockResolvedValue({ turn_id: id, state: "skip", truncated: true, events: [event] });
  api.copyTextToClipboard.mockResolvedValue(true);

  const user = userEvent.setup();
  renderTasks();
  const list = await screen.findByRole("list", { name: "最近回合列表" });
  const hint = "仅展示最近记录，部分回合可能缺少早期事件";
  expect(screen.getByRole("heading", { name: "最近回合" }).nextElementSibling?.textContent).toBe(hint);
  expect(within(list).getByText("已跳过")).toBeTruthy();
  expect(within(list).getByText(id.slice(0, 8))).toBeTruthy();
  await user.click(within(list).getByRole("button", { name: "复制 ID" }));
  expect(api.copyTextToClipboard).toHaveBeenLastCalledWith(id);
  expect(api.getTurn).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "刷新" }));
  await waitFor(() => expect(api.getTurns).toHaveBeenCalledTimes(2));
  const detailName = `查看回合详情：${id.slice(0, 8)}`;
  await user.click(within(list).getByRole("button", { name: detailName }));
  expect(await screen.findByText("回复检查")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "回合详情" }).nextElementSibling?.textContent).toBe(hint);
  expect(screen.getAllByText(hint)).toHaveLength(1);
  expect(screen.getByText("在回复检查时跳过，未记录该阶段耗时")).toBeTruthy();
  expect(api.getTurn).toHaveBeenLastCalledWith(id, { bot_id: 10001, group_id: 20001 });
  api.copyTextToClipboard.mockClear();
  await user.click(screen.getByRole("button", { name: "已复制" }));
  expect(api.copyTextToClipboard).toHaveBeenLastCalledWith(id);

  await user.click(screen.getByRole("button", { name: "刷新" }));
  await waitFor(() => expect(api.getTurn).toHaveBeenCalledTimes(2));
  expect(api.getTurns).toHaveBeenCalledTimes(2);
  await user.click(screen.getByRole("button", { name: "返回列表" }));
  expect(document.activeElement).toBe(await screen.findByRole("button", { name: detailName }));
});

it("switches sibling details using the existing list and displays only reported stage timings", async () => {
  const firstId = "aaaa1111111111111111111111111111";
  const secondId = "bbbb2222222222222222222222222222";
  const event = { ts: "2026-12-21T01:58:31.123Z", layer: "decision", stage: "reply_gate",
    decision: "skipped", reason: "noise", metrics: {} };
  const summary = (turn_id: string) => ({ turn_id, state: "skip", event_count: 1,
    updated_at: event.ts, last_event: event });
  api.getTurns.mockResolvedValue({ total: 2, items: [summary(firstId), summary(secondId)] });
  api.getTurn.mockImplementation(async id => ({ ...summary(id), truncated: true,
    events: id === firstId ? [
      event,
      { ...event, stage: "provider", metrics: { latency_ms: 2500 } },
      { ...event, stage: "provider", metrics: { latency_ms: 620, context_assembly_ms: 42 } },
      { ...event, stage: "delivery", metrics: { delivery_latency_ms: 1280, send_queue_wait_ms: 0, first_reply_latency_ms: -1 } },
    ] : [{ ...event, stage: "speak", layer: "perception", reason: "back_and_forth" }] }));

  const user = userEvent.setup();
  renderTasks();
  const opening = await screen.findByRole("button", { name: "查看回合详情：aaaa1111" });
  await user.click(opening);
  const rail = screen.getByRole("navigation", { name: "切换聊天回合" });
  const first = within(rail).getByRole("button", { name: /aaaa1111/ });
  const second = within(rail).getByRole("button", { name: /bbbb2222/ });
  expect(first.getAttribute("aria-current")).toBe("true");
  const timings = await screen.findByRole("region", { name: "阶段耗时" });
  expect(within(timings).getByText("最近一次模型调用")).toBeTruthy();
  expect(within(timings).getByText("620 毫秒")).toBeTruthy();
  expect(within(timings).getByText("42 毫秒")).toBeTruthy();
  expect(within(timings).getByText("1.28 秒")).toBeTruthy();
  expect(within(timings).getByText("0 毫秒")).toBeTruthy();
  expect(within(timings).queryByText("首条回复")).toBeNull();
  expect(within(timings).queryByText("2.5 秒")).toBeNull();

  await user.click(second);
  expect(second.getAttribute("aria-current")).toBe("true");
  expect(document.activeElement).toBe(second);
  expect(await screen.findByText("在接话筛选时跳过，未记录该阶段耗时")).toBeTruthy();
  expect(api.getTurn).toHaveBeenLastCalledWith(secondId, { bot_id: 10001, group_id: 20001 });
  expect(api.getTurns).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole("button", { name: "返回列表" }));
  expect(document.activeElement).toBe(await screen.findByRole("button", { name: "查看回合详情：aaaa1111" }));
});
