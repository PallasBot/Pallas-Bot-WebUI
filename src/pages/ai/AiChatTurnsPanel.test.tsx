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

it("opens the timeline, copies the full ID without navigating, refreshes the active view and restores focus", async () => {
  const id = "2e22ea0da16647f88840136785328246";
  const event = { ts: "2026-12-21T01:58:31Z", layer: "decision", stage: "reply_gate",
    decision: "skipped", reason: "noise", metrics: {} };
  api.getTurns.mockResolvedValue({ total: 1, items: [{ turn_id: id, state: "skip",
    event_count: 1, updated_at: event.ts, last_event: event }] });
  api.getTurn.mockResolvedValue({ turn_id: id, state: "skip", events: [event] });
  api.copyTextToClipboard.mockResolvedValue(true);

  const client = new QueryClient();
  const user = userEvent.setup();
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
  const list = await screen.findByRole("list", { name: "最近回合列表" });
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
