// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import AiObservationLayout from "./AiObservationLayout";
import AiTasksPage from "./AiTasksPage";
import TaskBodySection from "@/components/TaskBodySection";

const api = vi.hoisted(() => ({
  getTurns: vi.fn(),
  getTurn: vi.fn(),
  copyTextToClipboard: vi.fn(),
  bodyEnabled: false,
}));
vi.mock("@/api/chatTurnsApi", () => api);
vi.mock("@/utils/clipboard", () => ({ copyTextToClipboard: api.copyTextToClipboard }));
vi.mock("@/api/taskBodyApi", async load => ({
  ...await load<typeof import("@/api/taskBodyApi")>(),
  useTaskBodySetting: () => ({ data: { enabled: api.bodyEnabled, retention_hours: 24 } }),
}));
vi.mock("@/components/ai/AiObservationChromeTools", async (load) => ({
  ...await load<typeof import("@/components/ai/AiObservationChromeTools")>(),
  default: () => null,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  api.bodyEnabled = false;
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
    event_count: 1, updated_at: event.ts, last_event: event,
    trigger_preview: { text: "不得展示的旧列表正文", reply_text: "不得展示的旧回复", expires_at: Date.now() / 1000 + 60 } }] });
  api.getTurn.mockResolvedValue({ turn_id: id, state: "skip", truncated: true, events: [event],
    body: { input_text: "不得展示的旧缓存", expires_at: Date.now() / 1000 + 60 } });
  api.copyTextToClipboard.mockResolvedValue(true);

  const user = userEvent.setup();
  renderTasks();
  const list = await screen.findByRole("list", { name: "最近回合列表" });
  const hint = "仅展示最近记录，部分回合可能缺少早期事件";
  expect(screen.getByRole("heading", { name: /最近回合/ }).textContent).toContain(hint);
  expect(within(list).getByText("已跳过")).toBeTruthy();
  expect(within(list).getByText("决策")).toBeTruthy();
  expect(within(list).getByText("消息过短或无实质内容")).toBeTruthy();
  expect(within(list).queryByText("不得展示的旧列表正文")).toBeNull();
  expect(within(list).queryByText("不得展示的旧回复")).toBeNull();
  expect(list.querySelector("[data-task-scope]")).toBeNull();
  expect(list.querySelector(".task-record-facts svg.lucide-calendar-clock")).toBeTruthy();
  expect(within(list).getByText(id.slice(0, 8))).toBeTruthy();
  await user.click(within(list).getByRole("button", { name: "复制 ID" }));
  expect(api.copyTextToClipboard).toHaveBeenLastCalledWith(id);
  expect(api.getTurn).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "刷新" }));
  await waitFor(() => expect(api.getTurns).toHaveBeenCalledTimes(2));
  const detailName = `查看回合详情：${id.slice(0, 8)}`;
  await user.click(within(list).getByRole("button", { name: detailName }));
  expect(await screen.findByText("回复检查")).toBeTruthy();
  expect(screen.getByRole("searchbox", { name: "原因代码" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "回合详情" }).nextElementSibling?.textContent).toBe(hint);
  expect(screen.getAllByText(hint)).toHaveLength(1);
  expect(screen.getByText("在回复检查时跳过，未记录该阶段耗时")).toBeTruthy();
  expect(screen.queryByText("不得展示的旧缓存")).toBeNull();
  expect(screen.getByText("正文记录已关闭，开启后仅记录新任务")).toBeTruthy();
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
  api.getTurns.mockResolvedValue({ total: 2, items: [
    { ...summary(firstId), trigger_preview: { text: "触发语句", expires_at: Date.now() / 1000 + 60 } },
    { ...summary(secondId), trigger_preview: { text: "不得展示的过期列表语句", expires_at: Date.now() / 1000 - 1 } },
  ] });
  api.bodyEnabled = true;
  api.getTurn.mockImplementation(async id => ({ ...summary(id), truncated: true,
    body: id === firstId ? { input_text: "触发语句", output_text: "实际发出的第一泡", expires_at: Date.now() / 1000 + 60 }
      : { input_text: "不得展示的过期语句", expires_at: Date.now() / 1000 - 1 },
    events: id === firstId ? [
      event,
      { ...event, stage: "provider", decision: "failed", provider: "primary", model: "model-a",
        requested_provider: "primary", requested_model: "model-a", metrics: { latency_ms: 2500 } },
      { ...event, stage: "provider", decision: "success", provider: "backup", model: "model-b",
        requested_provider: "primary", requested_model: "model-a", reported_model: "provider/model-b-actual",
        metrics: { latency_ms: 620, context_assembly_ms: 42 } },
      { ...event, stage: "delivery", decision: "skipped", delivery_status: "failed", metrics: { delivery_latency_ms: 1280, send_queue_wait_ms: 0, first_reply_latency_ms: -1 } },
    ] : [{ ...event, stage: "speak", layer: "perception", reason: "back_and_forth" }] }));

  const user = userEvent.setup();
  renderTasks();
  const opening = await screen.findByRole("button", { name: "查看回合详情：aaaa1111" });
  const row = opening.closest("li")!;
  expect(within(row).getByText("触发语句")).toBeTruthy();
  expect(within(row).getByText("已跳过")).toBeTruthy();
  expect(within(row).getByText("决策")).toBeTruthy();
  expect(screen.queryByText("不得展示的过期列表语句")).toBeNull();
  expect(api.getTurns).toHaveBeenCalledWith(expect.objectContaining({ include_content: true }));
  await user.click(opening);
  const rail = screen.getByRole("navigation", { name: "切换聊天回合" });
  const first = within(rail).getByRole("button", { name: /aaaa1111/ });
  const second = within(rail).getByRole("button", { name: /bbbb2222/ });
  expect(first.getAttribute("aria-current")).toBe("true");
  const timings = await screen.findByRole("region", { name: "阶段耗时" });
  const body = screen.getByRole("region", { name: "消息正文" });
  expect(within(body).getByText("触发语句")).toBeTruthy();
  expect(within(body).getByText("实际发出的第一泡")).toBeTruthy();
  await user.click(within(body).getByRole("button", { name: "将实际回复添加到过滤词" }));
  const filterDialog = await screen.findByRole("dialog", { name: "添加过滤词" });
  expect((within(filterDialog).getByLabelText("屏蔽词") as HTMLTextAreaElement).value).toBe("实际发出的第一泡");
  expect(within(filterDialog).getByText("10001")).toBeTruthy();
  expect(within(filterDialog).getByText("20001")).toBeTruthy();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "添加过滤词" })).toBeNull());

  const delivery = within(screen.getByRole("region", { name: "回合时间线" })).getByText("投递").closest("li");
  expect(delivery?.getAttribute("data-tone")).toBe("error");
  const timeline = screen.getByRole("region", { name: "回合时间线" });
  expect(within(timeline).getByText("最早 → 最新")).toBeTruthy();
  expect(within(timeline).queryByText("reply_gate")).toBeNull();
  await user.click(within(timeline).getByRole("button", { name: "展开诊断详情" }));
  expect(within(timeline).getByText("reply_gate")).toBeTruthy();
  await user.click(within(timeline).getByRole("button", { name: "收起诊断详情" }));

  const routing = screen.getByRole("region", { name: "模型调用" });
  expect(within(routing).getByText("primary · model-a")).toBeTruthy();
  expect(within(routing).getByText("backup · model-b")).toBeTruthy();
  expect(within(routing).getByText("provider/model-b-actual")).toBeTruthy();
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
  expect(within(screen.getByRole("region", { name: "回合详情" })).queryByText("触发语句")).toBeNull();
  expect(screen.queryByText("实际发出的第一泡")).toBeNull();
  expect(screen.queryByText("不得展示的过期语句")).toBeNull();
  expect(screen.getByText("未记录正文或记录已过期")).toBeTruthy();
  expect(api.getTurn).toHaveBeenLastCalledWith(secondId, { bot_id: 10001, group_id: 20001 });
  expect(api.getTurns).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole("button", { name: "返回列表" }));
  expect(document.activeElement).toBe(await screen.findByRole("button", { name: "查看回合详情：aaaa1111" }));
});

it("hides expired body automatically while the same detail remains open", () => {
  vi.useFakeTimers();
  try {
    api.bodyEnabled = true;
    render(<TaskBodySection body={{ input_text: "限时文本", expires_at: Date.now() / 1000 + 1 }} />);
    expect(screen.getByText("限时文本")).toBeTruthy();
    act(() => { vi.advanceTimersByTime(1100); });
    expect(screen.queryByText("限时文本")).toBeNull();
    expect(screen.getByText("未记录正文或记录已过期")).toBeTruthy();
  } finally {
    vi.useRealTimers();
  }
});

it("replaces the trigger title with a diagnostic reason when a visible list preview expires", async () => {
  api.bodyEnabled = true;
  const event = { ts: "2026-12-21T01:58:31Z", layer: "perception", stage: "speak", decision: "skip", reason: "back_and_forth", metrics: {} };
  api.getTurns.mockImplementation(async () => ({ total: 1, items: [{
    turn_id: "abab1111111111111111111111111111", state: "skip", event_count: 1,
    updated_at: event.ts, last_event: event, trigger_preview: { text: "限时触发标题", expires_at: Date.now() / 1000 + 0.8 },
  }] }));
  renderTasks();
  const list = await screen.findByRole("list", { name: "最近回合列表" });
  expect(await within(list).findByText("限时触发标题")).toBeTruthy();
  await waitFor(() => expect(within(list).queryByText("限时触发标题")).toBeNull(), { timeout: 3000 });
  expect(within(list).getByText("群友正在交谈")).toBeTruthy();
});

it("applies reason-code filtering as typed and clears the filter", async () => {
  api.getTurns.mockResolvedValue({ total: 0, items: [] });
  const user = userEvent.setup();
  renderTasks();
  const input = await screen.findByRole("searchbox", { name: "原因代码" });
  await user.type(input, "queue_merged");
  await waitFor(() => expect(api.getTurns).toHaveBeenLastCalledWith(expect.objectContaining({ reason: "queue_merged" })));
  await user.click(screen.getByRole("button", { name: "清除筛选" }));
  await waitFor(() => expect(api.getTurns).toHaveBeenLastCalledWith(expect.objectContaining({ reason: undefined })));
});

it("renders window-wide counts and actual reply only for unexpired delivered turns", async () => {
  api.bodyEnabled = true;
  const event = { ts: "2026-12-21T01:58:31Z", layer: "execution", stage: "delivery", decision: "sent", reason: "delivery_complete", metrics: {} };
  const summary = (turn_id: string, state: string) => ({ turn_id, state, last_event: event, updated_at: event.ts, event_count: 1 });
  api.getTurns.mockResolvedValue({ total: 2, counts: { sent: 20, partial: 2, silent: 2, skip: 12, failed: 1, incomplete: 3 },
    items: [
      { ...summary("a".repeat(32), "sent"), trigger_preview: { text: "触发内容", reply_text: "实际回复", expires_at: Date.now() / 1000 + 60 } },
      { ...summary("b".repeat(32), "sent"), trigger_preview: { text: "", reply_text: "过期回复不可见", expires_at: Date.now() / 1000 - 1 } },
    ] });
  renderTasks();
  const stats = await screen.findByRole("region", { name: /聊天回合统计/ });
  for (const count of ["40", "22", "14", "1"]) expect(within(stats).getByText(count)).toBeTruthy();
  const list = await screen.findByRole("list", { name: "最近回合列表" });
  expect(list.textContent).toContain("回复：实际回复");
  expect(list.textContent).not.toContain("过期回复不可见");
  expect(screen.getByRole("searchbox", { name: "原因代码" }).compareDocumentPosition(screen.getByRole("combobox", { name: "状态" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("keeps routine stages compact and exposes structured diagnostic fields and original codes on demand", async () => {
  const id = "abab2222111111111111111111111111";
  const base = { ts: "2026-12-27T15:48:04Z", layer: "perception", stage: "speak",
    decision: "proceed", reason: "to_me", speak_trigger: "to_me", metrics: {} };
  const events = [
    base,
    { ...base, layer: "cognition", stage: "cognition", reason: "light_help", signals: ["relationship"] },
    { ...base, layer: "decision", stage: "decision", reason: "reply", factors: ["rule", "plain"], metrics: { latency_ms: 0 } },
    { ...base, layer: "perception", stage: "speak", decision: "skip", reason: "back_and_forth" },
  ];
  api.getTurns.mockResolvedValue({ total: 1, items: [{ turn_id: id, state: "skip", event_count: 4,
    updated_at: base.ts, last_event: events.at(-1) }] });
  api.getTurn.mockResolvedValue({ turn_id: id, state: "skip", events, truncated: false });
  const user = userEvent.setup();
  renderTasks();
  await user.click(await screen.findByRole("button", { name: "查看回合详情：abab2222" }));
  const timeline = await screen.findByRole("region", { name: "回合时间线" });
  expect(within(timeline).getByText("已分析")).toBeTruthy();
  expect(within(timeline).getByText("群友正在交谈")).toBeTruthy();
  expect(within(timeline).queryByText("消息明确指向 Bot")).toBeNull();
  expect(within(timeline).queryByText("light_help")).toBeNull();
  expect(within(timeline).queryByText("简单求助")).toBeNull();
  await user.click(within(timeline).getByRole("button", { name: "展开诊断详情" }));
  const cognition = within(timeline).getByText("会话理解").closest("li")!;
  expect(within(cognition).getByText("会话类型")).toBeTruthy();
  expect(within(cognition).getByText("简单求助")).toBeTruthy();
  expect(within(cognition).getByText("原因代码")).toBeTruthy();
  expect(within(cognition).getByText("light_help")).toBeTruthy();
  const decision = within(timeline).getByText("回复决策").closest("li")!;
  expect(within(decision).getByText("判断方式")).toBeTruthy();
  expect(within(decision).getByText("规则")).toBeTruthy();
  expect(within(decision).getByText("0 ms")).toBeTruthy();
  await user.click(within(timeline).getByRole("button", { name: "收起诊断详情" }));
  expect(within(timeline).queryByText("原因代码")).toBeNull();
  expect(within(timeline).getByText("群友正在交谈")).toBeTruthy();
});

it("keeps the reason search mounted in detail and returns to the filtered list on edit", async () => {
  const id = "a".repeat(32);
  const event = { ts: "2026-12-21T01:58:31Z", layer: "decision", stage: "reply_gate", decision: "skip", reason: "noise", metrics: {} };
  api.getTurns.mockResolvedValue({ total: 1, items: [{ turn_id: id, state: "skip", event_count: 1, updated_at: event.ts, last_event: event }] });
  api.getTurn.mockResolvedValue({ turn_id: id, state: "skip", events: [event] });
  const user = userEvent.setup();
  renderTasks();
  const search = screen.getByRole("searchbox", { name: "原因代码" });
  await user.click(await screen.findByRole("button", { name: "查看回合详情：aaaaaaaa" }));
  expect(screen.getByRole("region", { name: "回合详情" }).querySelector(".ai-task-detail-header")).toBeTruthy();
  expect(screen.getByRole("searchbox", { name: "原因代码" })).toBe(search);
  await user.type(search, "noise");
  await waitFor(() => expect(api.getTurns).toHaveBeenLastCalledWith(expect.objectContaining({ reason: "noise" })));
  expect(screen.queryByRole("region", { name: "回合详情" })).toBeNull();
  expect(document.activeElement).toBe(search);
});

it("filters by the five localized ambient reasons and keeps the reason-code search editable", async () => {
  Element.prototype.scrollIntoView ??= () => {};
  const reasons = [
    ["ambient_model_pass", "模型选择不接话"],
    ["ambient_select_error", "主动接话选题失败"],
    ["ambient_invalid_target", "选题目标无效"],
    ["ambient_expired", "主动接话已过期"],
    ["ambient_coalesced", "其他话题优先"],
  ];
  const ts = "2026-12-27T15:48:04Z";
  api.getTurns.mockResolvedValue({ total: reasons.length, items: reasons.map(([reason], i) => ({
    turn_id: String(i).repeat(32), state: "skip", event_count: 1, updated_at: ts,
    last_event: { ts, layer: "perception", stage: "speak", decision: "skip", reason, metrics: {} },
  })) });
  const user = userEvent.setup();
  renderTasks();
  const list = await screen.findByRole("list", { name: "最近回合列表" });
  for (const [, reason] of reasons) expect(within(list).getByText(reason)).toBeTruthy();

  const shortcut = screen.getByRole("combobox", { name: "主动观察原因" });
  const input = screen.getByRole<HTMLInputElement>("searchbox", { name: "原因代码" });
  await user.click(shortcut);
  const options = await screen.findByRole("listbox");
  for (const [, reason] of reasons) expect(within(options).getByRole("option", { name: reason })).toBeTruthy();
  await user.click(within(options).getByRole("option", { name: "选题目标无效" }));
  expect(input.value).toBe("ambient_invalid_target");
  await waitFor(() => expect(api.getTurns).toHaveBeenLastCalledWith(expect.objectContaining({ reason: "ambient_invalid_target", offset: 0 })));
  await user.clear(input);
  await user.paste("queue_merged");
  await waitFor(() => expect(api.getTurns).toHaveBeenLastCalledWith(expect.objectContaining({ reason: "queue_merged" })));
});

it("shows only reported ambient selection facts on the collapsed speak stage", async () => {
  const turn_id = "abcd".repeat(8);
  const ts = "2026-12-27T15:48:04Z";
  const base = { ts, layer: "perception", stage: "speak", decision: "skip", reason: "ambient_model_pass" };
  const events = [
    { ...base, signals: ["ambient_batch_3"], metrics: { latency_ms: 0 } },
    { ...base, reason: "ambient_expired", metrics: {} },
    { ...base, reason: "back_and_forth", signals: ["ambient_batch_invalid"], metrics: { latency_ms: 42 } },
    { ...base, stage: "provider", metrics: { latency_ms: 620 } },
  ];
  api.getTurns.mockResolvedValue({ total: 1, items: [{ turn_id, state: "skip", event_count: events.length,
    updated_at: ts, last_event: events[0] }] });
  api.getTurn.mockResolvedValue({ turn_id, state: "skip", events });
  const user = userEvent.setup();
  renderTasks();
  await user.click(await screen.findByRole("button", { name: "查看回合详情：abcdabcd" }));
  const timeline = await screen.findByRole("region", { name: "回合时间线" });
  const selected = within(timeline).getAllByRole("listitem")[0];
  expect(within(selected).getByText("模型选择不接话")).toBeTruthy();
  expect(selected.textContent).toContain("候选数 3");
  expect(selected.textContent).toContain("选题耗时 0 ms");
  expect(within(timeline).getAllByText("候选数")).toHaveLength(1);
  expect(within(timeline).getAllByText("选题耗时")).toHaveLength(1);
  expect(within(timeline).queryByText("ambient_batch_3")).toBeNull();
  await user.click(within(timeline).getByRole("button", { name: "展开诊断详情" }));
  expect(within(selected).getByText("ambient_batch_3")).toBeTruthy();
});
