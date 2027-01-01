// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AiObservationScopeProvider, useAiObservationScope } from "@/components/ai/AiObservationScopeContext";
import AiTasksPage from "./AiTasksPage";
import AiTaskTabs from "./AiTaskTabs";

const mediaApi = vi.hoisted(() => ({
  fetchMediaTasks: vi.fn(),
  fetchMediaTaskDetail: vi.fn(),
  copyTextToClipboard: vi.fn(),
}));
const agentApi = vi.hoisted(() => ({
  fetchAgentTasks: vi.fn(),
  fetchAgentPlatformOverview: vi.fn(),
  cancelAgentTask: vi.fn(),
  setAgentTaskPaused: vi.fn(),
  createAgentReminder: vi.fn(),
}));

const taskBodySetting = vi.hoisted(() => ({ enabled: false }));
vi.mock("@/api/taskBodyApi", async importOriginal => ({
  ...await importOriginal<typeof import("@/api/taskBodyApi")>(),
  useTaskBodySetting: () => ({ data: { enabled: taskBodySetting.enabled, retention_hours: 24 } }),
}));

vi.mock("@/api/mediaTasksApi", () => ({
  fetchMediaTasks: mediaApi.fetchMediaTasks,
  fetchMediaTaskDetail: mediaApi.fetchMediaTaskDetail,
}));
vi.mock("@/api/agentPlatformApi", () => agentApi);
vi.mock("@/utils/clipboard", () => ({ copyTextToClipboard: mediaApi.copyTextToClipboard }));
vi.mock("@/components/ai/AiObservationChromeContext", () => ({
  useRegisterAiObservationChrome: vi.fn(),
}));

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}${location.hash}`}</output>;
}

function ScopeProbe() {
  const { setBotId, setGroupId } = useAiObservationScope();
  return <><button onClick={() => setBotId("10002")}>切换测试 Bot</button><button onClick={() => setGroupId("20003")}>切换测试群</button></>;
}

function renderPage(entry: string, scopeProbe = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const rendered = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <AiObservationScopeProvider>
          <AiTaskTabs />
          <AiTasksPage />
          {scopeProbe ? <ScopeProbe /> : null}
          <LocationProbe />
        </AiObservationScopeProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...rendered, client };
}

const baseTask = {
  bot_id: 10001,
  group_id: 0,
  user_id: 20001,
  submitted_at: 1797081000,
  callback_received_at: 1797081010,
  finished_at: 1797081015,
  updated_at: 1797081015,
  queue_wait_ms: 10000,
  task_runtime_ms: 5000,
  duration_ms: 15000,
};

beforeEach(() => {
  vi.clearAllMocks();
  taskBodySetting.enabled = false;
  mediaApi.copyTextToClipboard.mockResolvedValue(true);
  mediaApi.fetchMediaTasks.mockResolvedValue({
    scope: { bot_id: 10001, group_id: 0 },
    capability: null,
    state: "all",
    counts: { all: 2, active: 1, succeeded: 1, failed: 0, cancelled: 0, timeout: 0 },
    total: 2,
    count: 2,
    offset: 0,
    limit: 20,
    items: [
      {
        ...baseTask,
        request_id: "sing-1",
        capability: "sing",
        state: "succeeded",
        failure_class: null,
        error: null,
        details: { song_id: 42, speaker: "pallas", file_size: 2048 },
        stages: [
          { event: "submitted", at: 1797081000 },
          { event: "stage", at: 1797081005, detail: "separate", status: "started" },
          { event: "callback_received", at: 1797081010 },
          { event: "succeeded", at: 1797081015 },
        ],
      },
      {
        ...baseTask,
        request_id: "tts-1",
        capability: "tts",
        state: "submitted",
        callback_received_at: null,
        finished_at: null,
        duration_ms: null,
        failure_class: null,
        error: null,
        details: { text_chars: 12 },
        stages: [{ event: "submitted", at: 1797081000 }, { event: "stage", at: 1797081001, detail: "synthesize", status: "started" }],
      },
    ],
  });
  mediaApi.fetchMediaTaskDetail.mockImplementation(async (requestId: string) => {
    const data = await mediaApi.fetchMediaTasks.getMockImplementation()!();
    return data.items.find((item: { request_id: string }) => item.request_id === requestId);
  });
  agentApi.fetchAgentTasks.mockResolvedValue({
    items: [],
    count: 0,
    total: 0,
    scope: { bot_id: 10001, group_id: 0 },
    open_tasks: 0,
    task_count: 0,
  });
});

afterEach(cleanup);

const getTurns = vi.hoisted(() => vi.fn());
vi.mock("@/api/chatTurnsApi", () => ({ getTurns, getTurn: getTurns }));

it("从合并回合跟到投递与反馈，切换群后不沿用详情", async () => {
  const user = userEvent.setup();
  const ts = "2026-12-21T09:00:00+08:00";
  const event = { ts, layer: "decision", stage: "reply_gate", decision: "skip", reason: "queue_merged", merged_into: "b", metrics: {} };
  const row = { turn_id: "a", state: "skip", last_event: event, event_count: 1, updated_at: ts, started_at: ts };
  getTurns.mockResolvedValueOnce({ items: [row], total: 1 })
    .mockResolvedValueOnce({ ...row, events: [event] })
    .mockResolvedValueOnce({ ...row, turn_id: "b", state: "sent", events: [
      { ts, layer: "execution", stage: "delivery", decision: "sent", metrics: { tool_call_count: 0 } },
      { ts, layer: "feedback", stage: "feedback", decision: "success", reason: "engaged", metrics: {} },
    ] }).mockResolvedValue({ items: [], total: 0 });
  renderPage("/ai/tasks?tab=turns&bot=10001&group=20002", true);
  await user.click(await screen.findByText("已合并到其他回合"));
  await user.click(await screen.findByText("跟踪合并后的回合"));
  expect(await screen.findByText("积极回应")).toBeTruthy();
  expect(getTurns).toHaveBeenCalledWith("b", { bot_id: 10001, group_id: 20002 });
  await user.click(screen.getByText("切换测试群"));
  await waitFor(() => expect(screen.queryByText("积极回应")).toBeNull());
});

it("lists media tasks with scope, capability filters, details, stages and copy ID", async () => {
  const user = userEvent.setup();
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");

  expect(await screen.findByText("歌曲 42")).toBeTruthy();
  expect(screen.getByText("12 字")).toBeTruthy();
  expect(screen.getByText("语音合成 · 进行中")).toBeTruthy();
  expect(screen.getByRole("combobox", { name: "媒体任务状态筛选" }).textContent).toContain("全部状态 2");
  expect(mediaApi.fetchMediaTasks).toHaveBeenCalledWith({
    botId: 10001,
    groupId: 0,
    capability: undefined,
    state: "all",
    offset: 0,
    limit: 20,
  });
  expect(screen.getByRole("tab", { name: "媒体任务" }).getAttribute("aria-selected")).toBe("true");

  await user.click(screen.getByRole("button", { name: "查看详情：唱歌 歌曲 42" }));
  const detail = screen.getByRole("region", { name: "任务详情" });
  expect(within(detail).getByText("人声分离")).toBeTruthy();
  expect(within(detail).getByText("已开始")).toBeTruthy();
  expect(within(detail).queryByText("进行中")).toBeNull();
  expect(within(detail).getByText("收到媒体服务结果")).toBeTruthy();
  expect(within(detail).getByText("已送达")).toBeTruthy();
  expect(within(detail).getByText("2.0 KB")).toBeTruthy();
  expect(within(detail).getByText("pallas")).toBeTruthy();
  await user.click(within(detail).getByRole("button", { name: "复制 ID" }));
  expect(mediaApi.copyTextToClipboard).toHaveBeenCalledWith("sing-1");
  expect(within(detail).getByRole("button", { name: "已复制" })).toBeTruthy();

  const capability = screen.getByRole("combobox", { name: "媒体能力筛选" });
  capability.focus();
  await user.keyboard("{ArrowDown}");
  await user.click(await screen.findByRole("option", { name: "牛牛说" }));
  expect(screen.queryByRole("region", { name: "任务详情" })).toBeNull();
  await waitFor(() => expect(mediaApi.fetchMediaTasks).toHaveBeenLastCalledWith(
    expect.objectContaining({ capability: "tts", offset: 0 }),
  ));
  expect(screen.getByTestId("location").textContent).toContain("capability=tts");

  const state = screen.getByRole("combobox", { name: "媒体任务状态筛选" });
  state.focus();
  await user.keyboard("{ArrowDown}");
  expect(await screen.findByRole("option", { name: "进行中 1" })).toBeTruthy();
  await user.click(screen.getByRole("option", { name: "已成功 1" }));
  await waitFor(() => expect(mediaApi.fetchMediaTasks).toHaveBeenLastCalledWith(
    expect.objectContaining({ state: "succeeded", offset: 0 }),
  ));
});

it("shows failed media tasks with a readable reason and preserves scope validation", async () => {
  mediaApi.fetchMediaTasks.mockResolvedValue({
    scope: { bot_id: 10001, group_id: 0 },
    capability: null,
    state: "all",
    counts: { all: 1, active: 0, succeeded: 0, failed: 1, cancelled: 0, timeout: 0 },
    total: 1,
    count: 1,
    offset: 0,
    limit: 20,
    items: [
      {
        ...baseTask,
        request_id: "tts-failed",
        capability: "tts",
        state: "failed",
        failure_class: "delivery_failed",
        error: "delivery_failed",
        details: { text_chars: 5 },
        stages: [
          { event: "submitted", at: 1797081000 },
          { event: "failed", at: 1797081015 },
        ],
      },
    ],
  });
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  expect(await screen.findByText("媒体未能送达")).toBeTruthy();

  cleanup();
  renderPage("/ai/tasks?tab=media&bot=bad");
  expect(await screen.findByText("Bot QQ 与群号须为有效的非负整数")).toBeTruthy();
  expect(mediaApi.fetchMediaTasks).toHaveBeenCalledTimes(1);
});

it("switches between AI reminders and media tasks while keeping scope", async () => {
  const user = userEvent.setup();
  renderPage("/ai/tasks?bot=10001&group=0");
  expect(screen.getAllByRole("tab").map(tab => tab.textContent)).toEqual(["媒体任务", "聊天回合", "复读记录", "AI 提醒"]);
  expect(screen.getByRole("tab", { name: "媒体任务" }).getAttribute("aria-selected")).toBe("true");
  expect(await screen.findByText("歌曲 42")).toBeTruthy();

  await user.click(screen.getByRole("tab", { name: "AI 提醒" }));
  expect(await screen.findByRole("heading", { name: "Bot 10001 · 私聊" })).toBeTruthy();
  expect(agentApi.fetchAgentTasks).toHaveBeenCalledWith(expect.objectContaining({
    botId: 10001,
    groupId: 0,
  }));
  expect(screen.getByTestId("location").textContent).toBe("/ai/tasks?bot=10001&group=0&tab=reminders");
});

it("falls back to media for an unknown tab and keeps the task URL context when switching", async () => {
  renderPage("/tasks?tab=unknown&bot=10001&group=0#tasks");
  expect(screen.getByRole("tab", { name: "媒体任务" }).getAttribute("aria-selected")).toBe("true");
  expect(await screen.findByText("歌曲 42")).toBeTruthy();
  await userEvent.click(screen.getByRole("tab", { name: "AI 提醒" }));
  expect(screen.getByTestId("location").textContent).toBe("/tasks?tab=reminders&bot=10001&group=0#tasks");
});

it("keeps Task navigation usable when an older media response does not confirm its scope", async () => {
  mediaApi.fetchMediaTasks.mockResolvedValue({ items: [], total: 0, count: 0 });
  renderPage("/ai/tasks");
  expect((await screen.findByRole("alert")).textContent).toContain("服务返回的任务范围与所选范围不一致");
  expect(screen.getByRole("tab", { name: "AI 提醒" })).toBeTruthy();
});

it("explains missing media-task routes without showing a false zero count", async () => {
  mediaApi.fetchMediaTasks.mockRejectedValue(Object.assign(new Error("Request failed with status code 404"), {
    isAxiosError: true,
    response: { status: 404 },
  }));
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  expect(await screen.findByText(/当前 Bot 尚不支持媒体任务接口/)).toBeTruthy();
  expect(screen.queryByText("共 0 条")).toBeNull();
});

it("restores scope, search, date, state and deep-linked task from URL", async () => {
  mediaApi.fetchMediaTasks.mockImplementation(async params => ({
    scope: { bot_id: 10001, group_id: 0 }, state: params.state, q: params.q,
    submitted_from: params.submittedFrom, submitted_to: params.submittedTo,
    counts: { all: 0 }, items: [], total: 0, count: 0, offset: 0, limit: 20,
  }));
  mediaApi.fetchMediaTaskDetail.mockResolvedValue({
    ...baseTask, request_id: "older-task", capability: "sing", state: "succeeded",
    stages: [{ event: "submitted", at: 1797081000 }], details: { song_id: "88" },
  });
  renderPage("/ai/tasks?tab=media&bot=10001&group=0&state=succeeded&period=today&q=88&request=older-task");
  await waitFor(() => expect(mediaApi.fetchMediaTasks).toHaveBeenCalledWith(expect.objectContaining({
    botId: 10001, groupId: 0, state: "succeeded", q: "88",
    submittedFrom: expect.any(Number), submittedTo: expect.any(Number),
  })));
  expect(await screen.findByRole("region", { name: "任务详情" })).toBeTruthy();
  expect(mediaApi.fetchMediaTaskDetail).toHaveBeenCalledWith("older-task", { botId: 10001, groupId: 0 });
  expect(screen.getByRole("link", { name: "运行日志" }).getAttribute("href")).toBe("/logs?q=older-task");
});

it("keeps terminal detail when the active list no longer contains the task", async () => {
  const user = userEvent.setup();
  const data = await mediaApi.fetchMediaTasks.getMockImplementation()!();
  const active = data.items[1];
  mediaApi.fetchMediaTasks.mockResolvedValueOnce({ ...data, state: "active", items: [active], total: 1, count: 1 });
  mediaApi.fetchMediaTaskDetail.mockResolvedValue({
    ...active, state: "succeeded", stages: [{ event: "succeeded", at: 1797081015 }],
    finished_at: 1797081015, duration_ms: 15000,
  });
  const { client } = renderPage("/ai/tasks?tab=media&bot=10001&group=0&state=active");
  await user.click(await screen.findByRole("button", { name: "查看详情：牛牛说 12 字" }));
  const detail = await screen.findByRole("region", { name: "任务详情" });
  expect(await within(detail).findByText("已送达")).toBeTruthy();
  await act(async () => {
    const list = client.getQueryCache().findAll({ queryKey: ["media-tasks"] }).find(q => q.queryKey[1] !== "detail");
    if (!list) throw new Error("missing task list query");
    client.setQueryData(list.queryKey, { ...data, state: "active", items: [], total: 0, count: 0 });
  });
  expect(within(screen.getByRole("region", { name: "任务详情" })).getByText("已成功")).toBeTruthy();
});

it("retries polling after a temporary 503 instead of permanently stopping", async () => {
  vi.useFakeTimers();
  try {
    const transient = Object.assign(new Error("temporary outage"), { isAxiosError: true, response: { status: 503 } });
    mediaApi.fetchMediaTasks.mockRejectedValueOnce(transient).mockRejectedValueOnce(transient).mockRejectedValueOnce(transient);
    renderPage("/ai/tasks?tab=media&bot=10001&group=0");
    await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
    expect(mediaApi.fetchMediaTasks.mock.calls.length).toBeGreaterThanOrEqual(3);
    await act(async () => { await vi.advanceTimersByTimeAsync(65000); });
    expect(mediaApi.fetchMediaTasks.mock.calls.length).toBeGreaterThan(3);
    expect(screen.getByText("歌曲 42")).toBeTruthy();
  } finally {
    vi.useRealTimers();
  }
});

function mockMediaRows(items: Array<Record<string, unknown>>) {
  mediaApi.fetchMediaTasks.mockResolvedValue({
    scope: { bot_id: 10001, group_id: 0 }, state: "all", capability: null,
    counts: { all: items.length, active: 0 }, items, total: items.length, count: items.length, offset: 0, limit: 20,
  });
}

it.each([
  ["submit_failed", "提交失败", "检查连接及服务日志"],
  ["connect_failed", "未建立媒体服务连接", "检查媒体服务地址及网络"],
  ["submit_rejected", "媒体服务拒绝提交", "检查请求参数及服务日志"],
  ["connect_error", "媒体服务连接失败", "检查媒体服务地址及网络"],
  ["auth_failed", "媒体服务鉴权失败", "检查服务密钥"],
  ["queue_failed", "未能入队", "检查执行队列及服务日志"],
  ["download_failed", "原曲下载失败", "检查歌曲来源及网络"],
  ["separation_failed", "人声分离失败", "检查分离模型及服务日志"],
  ["synthesis_failed", "语音合成失败", "检查语音模型及服务日志"],
  ["model_unavailable", "模型不可用", "检查模型就绪情况"],
  ["worker_lost", "执行进程中断", "检查 Worker 及服务日志"],
  ["delivery_failed", "媒体未能送达", "检查账号及发送日志"],
  ["delivery_unknown", "无法确认是否送达", "先查看聊天记录，避免重复发送"],
  ["timeout", "等待结果超时", "检查任务阶段及服务日志，避免重复提交"],
  ["task_failed", "媒体服务执行失败", "查看报错日志"],
])("uses the same safe diagnosis for %s in the list and detail", async (failure, label, hint) => {
  const user = userEvent.setup();
  const state = failure === "delivery_unknown" || failure === "worker_lost" ? "interrupted" : failure === "timeout" ? "timeout" : "failed";
  mockMediaRows([{ ...baseTask, request_id: "diagnostic-1", capability: "tts", state, failure_class: failure, error: "raw upstream exception SECRET", details: { text_chars: 7 } }]);
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  expect(await screen.findByText(label)).toBeTruthy();
  expect(screen.getByText(hint)).toBeTruthy();
  expect(screen.queryByText(/SECRET|明确拒绝提交/)).toBeNull();
  await user.click(screen.getByRole("button", { name: "查看详情：牛牛说 7 字" }));
  const detail = await screen.findByRole("region", { name: "任务详情" });
  expect(within(detail).getByText(label)).toBeTruthy();
  expect(within(detail).getByText(hint)).toBeTruthy();
  expect(within(detail).getByRole("link", { name: "报错日志" }).getAttribute("href")).toBe("/log-errors?q=diagnostic-1");
  expect(within(detail).queryByText(/SECRET/)).toBeNull();
});

it.each([true, false])("shows draw request only in scoped detail with confirmed body recording enabled: %s", async enabled => {
  taskBodySetting.enabled = enabled;
  const user = userEvent.setup();
  const row = { ...baseTask, request_id: "draw-body", capability: "draw", state: "succeeded", details: {
    requested_model: "model-request", requested_gateway: "primary", requested_provider: "provider-a",
    last_model: "model-backup", last_gateway: "fallback-1", last_provider: "provider-b",
    processed_model: "model-backup", processed_gateway: "fallback-1", processed_provider: "provider-b",
    delivered_model: "model-backup", delivered_gateway: "fallback-1", delivered_provider: "provider-b",
    response_model: enabled ? "model-reported" : undefined, route_fallback: true, last_http_status: 200,
  } };
  mockMediaRows([row]);
  mediaApi.fetchMediaTaskDetail.mockResolvedValue({
    ...row, body: { references: [{name: "黍", thumbnail: "data:image/webp;base64,AAAA"}], input_text: "画一只小羊", output_text: "已投递图片", expires_at: Date.now() / 1000 + 60 },
  });
  await act(async () => { renderPage("/ai/tasks?tab=media&bot=10001&group=0"); });
  await screen.findByRole("button", { name: "查看详情：画画 生成图片" }, { timeout: 10000 });
  expect(screen.queryByText("画一只小羊")).toBeNull();
  await user.click(screen.getByRole("button", { name: "查看详情：画画 生成图片" }));
  const detail = await screen.findByRole("region", { name: "任务详情" }, { timeout: 10000 });
  const routing = within(detail).getByRole("region", { name: "模型与路由" });
  expect(within(within(routing).getByRole("group", { name: "首次请求" })).getByText("model-request")).toBeTruthy();
  expect(within(within(routing).getByRole("group", { name: "末次尝试" })).getByText("model-backup")).toBeTruthy();
  expect(within(within(routing).getByRole("group", { name: "处理线路请求模型" })).getByText("model-backup")).toBeTruthy();
  expect(within(routing).getByText("HTTP 200")).toBeTruthy();
  expect(within(routing).getAllByText("备用线路 2").length).toBeGreaterThanOrEqual(1);
  expect(within(routing).getByText("已切换")).toBeTruthy();
  expect(within(routing).getByText(enabled ? "model-reported" : "无法确认")).toBeTruthy();
  if (enabled) {
    expect(await screen.findByText("画一只小羊", {}, { timeout: 10000 })).toBeTruthy();
    expect(screen.getByText("已投递图片")).toBeTruthy();
    expect(screen.getByAltText("参考图 1 · 黍")).toBeTruthy();
  } else {
    expect(screen.queryByText("画一只小羊")).toBeNull();
    expect(screen.queryByAltText("参考图 1 · 黍")).toBeNull();
    expect(screen.getByText("正文记录已关闭，开启后仅记录新任务")).toBeTruthy();
  }
}, 20000);

it.each([false, true])("navigates from the media failure hint to archived errors (detail=%s)", async detail => {
  const user = userEvent.setup();
  mockMediaRows([{ ...baseTask, request_id: "failed-draw-123", capability: "draw", state: "failed", failure_class: "task_failed", details: {} }]);
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  await screen.findByText("媒体服务执行失败");
  if (detail) await user.click(screen.getByRole("button", { name: "查看详情：画画 生成图片" }));
  const scope = detail ? await screen.findByRole("region", { name: "任务详情" }) : screen.getByRole("list", { name: "媒体任务列表" });
  const link = within(scope).getByRole("link", { name: "查看报错日志" });
  expect(link.getAttribute("href")).toBe("/log-errors?q=failed-draw-123");
  await user.click(link);
  expect(screen.getByTestId("location").textContent).toBe("/log-errors?q=failed-draw-123");
});

it("treats cancellation as a normal log search rather than a reported failure", async () => {
  const user = userEvent.setup();
  mockMediaRows([{ ...baseTask, request_id: "cancelled-draw", capability: "draw", state: "cancelled", details: {} }]);
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  const link = await screen.findByRole("link", { name: "查看运行日志" });
  expect(screen.queryByRole("link", { name: "查看报错日志" })).toBeNull();
  await user.click(link);
  expect(screen.getByTestId("location").textContent).toBe("/logs?q=cancelled-draw");
});

it("never renders unknown error/stage/status or raw terminal details", async () => {
  const user = userEvent.setup();
  mockMediaRows([{ ...baseTask, request_id: "opaque-1", capability: "sing", state: "failed", failure_class: "X_SECRET_CLASS", error: "/var/private/SECRET", details: { song_id: 42 }, stages: [
    { event: "submitted", at: 1797081000, detail: "X_SECRET_LOCAL" },
    { event: "stage", detail: "X_SECRET_STAGE", status: "X_SECRET_STATUS", at: 1797081005 },
    { event: "stage", detail: "load_model", status: "X_SECRET_STATUS", at: 1797081006 },
    { event: "X_SECRET_EVENT", at: 1797081007, detail: "X_SECRET_EX" },
    { event: "failed", detail: "X_SECRET_DETAIL", at: 1797081010 },
  ] }]);
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  expect(await screen.findByText("任务失败")).toBeTruthy();
  expect(screen.queryByText(/SECRET/)).toBeNull();
  await user.click(screen.getByRole("button", { name: "查看详情：唱歌 歌曲 42" }));
  const detail = await screen.findByRole("region", { name: "任务详情" });
  expect(within(detail).getByText("加载模型")).toBeTruthy();
  expect(within(detail).queryByText(/SECRET/)).toBeNull();
});

it.each(["interrupted", "timeout"])("shows the last known non-terminal stage for %s without leaking newer unknown stages", async state => {
  const user = userEvent.setup();
  mockMediaRows([{ ...baseTask, request_id: "terminal-1", capability: "sing", state, callback_received_at: null, failure_class: state === "interrupted" ? "delivery_unknown" : "timeout", details: { song_id: 42 }, stages: [
    { event: "submitted", at: 1797081000 },
    { event: "stage", detail: "separate", status: "completed", at: 1797081003 },
    { event: "stage", detail: "load_model", status: "started", at: 1797081005 },
    { event: "stage", detail: "unknown-raw", status: "started", at: 1797081007 },
    { event: state, at: 1797081010 },
  ] }]);
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  const latest = "最近阶段：加载模型 · 已开始";
  const list = await screen.findByRole("list", { name: "媒体任务列表" });
  expect(list.querySelector(".task-record-diagnostics")?.textContent).toContain(latest);
  await user.click(screen.getByRole("button", { name: "查看详情：唱歌 歌曲 42" }));
  const detail = await screen.findByRole("region", { name: "任务详情" });
  expect(within(detail).getByText(latest)).toBeTruthy();
  expect(within(detail).queryByText(/unknown-raw/)).toBeNull();
});

it.each([
  { name: "new confirmed zero send", fields: { delivery_started_at: 1797081010, delivery_finished_at: 1797081010, delivery_ms: 0 }, expected: "投递 0 毫秒", hidden: "回调至结束" },
  { name: "legacy callback interval", fields: { delivery_ms: 1234 }, expected: "回调至结束 1.2 秒", hidden: "投递" },
  { name: "new unknown send", fields: { delivery_started_at: 1797081010, delivery_finished_at: null, delivery_ms: null }, expected: null, hidden: "投递" },
  { name: "new pre-send failure", fields: { delivery_started_at: null, delivery_finished_at: null, delivery_ms: null }, expected: null, hidden: "回调至结束" },
  { name: "invalid duration", fields: { delivery_started_at: 1797081015, delivery_finished_at: 1797081010, delivery_ms: 0 }, expected: null, hidden: "投递" },
])("distinguishes delivery timing from legacy timing: $name", async ({ fields, expected, hidden }) => {
  mockMediaRows([]);
  mediaApi.fetchMediaTaskDetail.mockResolvedValue({ ...baseTask, request_id: "timing-1", capability: "tts", state: "failed", failure_class: "delivery_failed", details: {}, queue_wait_ms: 0, callback_wait_ms: 0, task_runtime_ms: 0, duration_ms: null, ...fields });
  renderPage("/ai/tasks?tab=media&bot=10001&group=0&request=timing-1");
  const detail = await screen.findByRole("region", { name: "任务详情" });
  expect(within(within(detail).getByRole("group", { name: "排队" })).getByText("0 毫秒")).toBeTruthy();
  expect(within(within(detail).getByRole("group", { name: "执行" })).getByText("0 毫秒")).toBeTruthy();
  expect(within(within(detail).getByRole("group", { name: "提交至回调" })).getByText("0 毫秒")).toBeTruthy();
  if (expected) {
    const [label, ...valueParts] = expected.split(" ");
    expect(within(within(detail).getByRole("group", { name: label })).getByText(valueParts.join(" "))).toBeTruthy();
  }
  expect(within(detail).queryByRole("group", { name: hidden })).toBeNull();
  expect(within(detail).queryByText(/^耗时 /)).toBeNull();
});

it("returns keyboard focus to the row opening detail, and to search when the row disappears", async () => {
  const user = userEvent.setup();
  const { client } = renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  const open = await screen.findByRole("button", { name: "查看详情：唱歌 歌曲 42" });
  await user.click(open);
  let back = screen.getByRole("button", { name: "返回列表" });
  expect(document.activeElement).toBe(back);
  await user.click(back);
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "查看详情：唱歌 歌曲 42" }));
  await user.click(screen.getByRole("button", { name: "查看详情：唱歌 歌曲 42" }));
  await act(async () => {
    const list = client.getQueryCache().findAll({ queryKey: ["media-tasks"] }).find(q => q.queryKey[1] !== "detail");
    if (!list) throw new Error("missing task list query");
    const data = list.state.data as { items: Array<Record<string, unknown>> };
    client.setQueryData(list.queryKey, { ...data, items: data.items.filter(item => item.request_id !== "sing-1"), count: 1, total: 1 });
  });
  back = screen.getByRole("button", { name: "返回列表" });
  await user.click(back);
  expect(document.activeElement).toBe(screen.getByRole("searchbox", { name: "搜索任务" }));
});

it("hides list pagination in detail and restores it on return", async () => {
  const user = userEvent.setup();
  const first = { ...baseTask, request_id: "first-page", capability: "sing", state: "succeeded", details: { song_id: 42 } };
  mediaApi.fetchMediaTasks.mockImplementation(async params => ({
    scope: { bot_id: 10001, group_id: 0 }, state: params.state,
    counts: { all: 21, active: 0 }, items: params.offset === 0 ? [first] : [{ ...first, request_id: "second-page", details: { song_id: 43 } }],
    total: 21, count: params.offset === 0 ? 20 : 1, offset: params.offset, limit: 20,
  }));
  mediaApi.fetchMediaTaskDetail.mockResolvedValue(first);
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  await user.click(await screen.findByRole("button", { name: "查看详情：唱歌 歌曲 42" }));
  expect(screen.queryByRole("button", { name: "下一页" })).toBeNull();
  expect(within(screen.getByRole("region", { name: "任务详情" })).getByText("first-page")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "返回列表" }));
  await user.click(screen.getByRole("button", { name: "下一页" }));
  await screen.findByText("第 21–21 条，共 21 条");
  expect(screen.queryByRole("region", { name: "任务详情" })).toBeNull();
});

it("uses persisted local send evidence when a terminal legacy timeline lacks the delivery stage", async () => {
  mockMediaRows([]);
  mediaApi.fetchMediaTaskDetail.mockResolvedValue({ ...baseTask, request_id: "claimed-old", capability: "tts", state: "interrupted", failure_class: "delivery_unknown", delivery_started_at: 1797081011, delivery_finished_at: null, stages: [{ event: "submitted", at: 1797081000 }] });
  renderPage("/ai/tasks?tab=media&bot=10001&group=0&request=claimed-old");
  const detail = await screen.findByRole("region", { name: "任务详情" });
  expect(within(detail).getByText("最近阶段：开始投递")).toBeTruthy();
  expect(within(detail).getByText("先查看聊天记录，避免重复发送")).toBeTruthy();
});

it("clears detail and rejects mismatched items when the Bot or group changes", async () => {
  const user = userEvent.setup();
  const old = { ...baseTask, request_id: "old-scope", capability: "sing", state: "succeeded", details: { song_id: 42 } };
  mediaApi.fetchMediaTasks.mockImplementation(async params => ({
    scope: { bot_id: params.botId, group_id: params.groupId }, state: params.state,
    counts: { all: 1, active: 0 }, items: [old], total: 1, count: 1, offset: params.offset, limit: 20,
  }));
  mediaApi.fetchMediaTaskDetail.mockResolvedValue(old);
  renderPage("/ai/tasks?tab=media&bot=10001&group=0&request=old-scope", true);
  expect(await screen.findByRole("region", { name: "任务详情" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "切换测试 Bot" }));
  await screen.findByText("部分任务归属与所选范围不一致，已隐藏");
  expect(screen.queryByRole("region", { name: "任务详情" })).toBeNull();
  expect(screen.queryByText("歌曲 42")).toBeNull();
  expect(screen.getByTestId("location").textContent).not.toContain("request=");
  await user.click(screen.getByRole("button", { name: "切换测试群" }));
  await waitFor(() => expect(mediaApi.fetchMediaTasks).toHaveBeenLastCalledWith(expect.objectContaining({ botId: 10002, groupId: 20003 })));
  expect(screen.queryByText("歌曲 42")).toBeNull();
  expect(mediaApi.fetchMediaTaskDetail).toHaveBeenCalledTimes(1);
});

it("does not leak unknown API errors in the list", async () => {
  mediaApi.fetchMediaTasks.mockRejectedValue(Object.assign(new Error("/var/private/SECRET"), {
    isAxiosError: true, response: { status: 403, data: { detail: "raw SECRET" } },
  }));
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  expect(await screen.findByText(/媒体任务暂不可用/)).toBeTruthy();
  expect(screen.queryByText(/SECRET/)).toBeNull();
});

it("polls a live detail, then removes the animation and keeps start events as history", async () => {
  vi.useFakeTimers();
  try {
    const task = {
      ...baseTask, request_id: "polling-live", capability: "sing", state: "running",
      callback_received_at: null, finished_at: null,
      stages: [{ event: "stage", detail: "download", status: "started", at: 1797081005 }],
    };
    mockMediaRows([]);
    mediaApi.fetchMediaTaskDetail.mockReset().mockResolvedValueOnce(task).mockResolvedValue({
      ...task, state: "succeeded",
      stages: [...task.stages,
        { event: "stage", detail: "download", status: "completed", at: 1797081006 },
        { event: "succeeded", at: 1797081015 }],
    });
    renderPage("/ai/tasks?tab=media&bot=10001&group=0&request=polling-live");
    await act(async () => { await vi.advanceTimersByTimeAsync(20); });
    const detail = screen.getByRole("region", { name: "任务详情" });
    const history = within(detail).getByRole("region", { name: "任务阶段" });
    expect(within(history).getByText("进行中")).toBeTruthy();
    expect(detail.querySelector(".status-tone--pending")).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(3200); });
    expect(within(history).queryByText("进行中")).toBeNull();
    expect(within(history).getByText("已开始")).toBeTruthy();
    expect(within(history).getByText("完成")).toBeTruthy();
    expect(within(history).getByText("已送达")).toBeTruthy();
    expect(detail.querySelector(".status-tone--pending")).toBeNull();
    const calls = mediaApi.fetchMediaTaskDetail.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
    expect(mediaApi.fetchMediaTaskDetail.mock.calls).toHaveLength(calls);
  } finally {
    vi.useRealTimers();
  }
});

it("backs off a detail request failure and resumes without clearing selection, then stops active detail polling", async () => {
  vi.useFakeTimers();
  try {
    const transient = Object.assign(new Error("upstream SECRET"), { isAxiosError: true, response: { status: 503 } });
    const terminal = { ...baseTask, request_id: "recover-detail", capability: "tts", state: "interrupted", failure_class: "delivery_unknown" };
    mockMediaRows([]);
    mediaApi.fetchMediaTaskDetail.mockReset().mockRejectedValueOnce(transient).mockRejectedValueOnce(transient).mockRejectedValueOnce(transient).mockResolvedValue(terminal);
    renderPage("/ai/tasks?tab=media&bot=10001&group=0&request=recover-detail");
    await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
    expect(mediaApi.fetchMediaTaskDetail.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(screen.getByTestId("location").textContent).toContain("request=recover-detail");
    expect(screen.queryByText(/SECRET/)).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(65000); });
    expect(screen.getByRole("region", { name: "任务详情" })).toBeTruthy();
    expect(screen.getByText("无法确认是否送达")).toBeTruthy();
    const calls = mediaApi.fetchMediaTaskDetail.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
    expect(mediaApi.fetchMediaTaskDetail.mock.calls.length).toBe(calls);
  } finally {
    vi.useRealTimers();
  }
});

it.each([true, false, null, undefined])("only shows non-deliverable when hard local expiry is proven (%s)", async expired => {
  const user = userEvent.setup();
  const task = { ...baseTask, request_id: "timeout-binding", capability: "sing", state: "timeout", failure_class: "timeout", details: { song_id: 44 }, ...(expired === undefined ? {} : { callback_binding_expired: expired }) };
  mockMediaRows([task]);
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  expect(await screen.findByText("等待结果超时")).toBeTruthy();
  const message = "Bot 回调登记已过期，不可再投递";
  expect(screen.queryByText(message) != null).toBe(expired === true);
  expect(screen.queryByText(/可以再投递|可重发/)).toBeNull();
  await user.click(screen.getByRole("button", { name: "查看详情：唱歌 歌曲 44" }));
  const detail = await screen.findByRole("region", { name: "任务详情" });
  expect(within(detail).queryByText(message) != null).toBe(expired === true);
});

it("does not assert delivery failure for an interrupted legacy row with conflicting failure code", async () => {
  mockMediaRows([{ ...baseTask, request_id: "legacy-contradiction", capability: "tts", state: "interrupted", failure_class: "delivery_failed", callback_received_at: null }]);
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  expect(await screen.findByText("无法确认是否送达")).toBeTruthy();
  expect(screen.getByRole("list", { name: "媒体任务列表" }).querySelector(".task-record-diagnostics")?.textContent).toContain("最近阶段：已提交");
  expect(screen.queryByText("媒体未能送达")).toBeNull();
});

it.each([
  { details: { song_name: " 晴天 ", song_artist: " 周杰伦 ", song_id: 12345 }, summary: "晴天 - 周杰伦", name: "晴天", artist: "周杰伦" },
  { details: { song_name: "合唱曲", song_artist: "歌手甲 / 歌手乙" }, summary: "合唱曲 - 歌手甲 / 歌手乙", name: "合唱曲", artist: "歌手甲 / 歌手乙" },
  { details: { song_name: "晴天", song_artist: "  " }, summary: "晴天", name: "晴天" },
  { details: { song_name: "晴天", song_artist: 123 }, summary: "晴天", name: "晴天" },
  { details: { song_name: "  ", song_artist: "不能用于摘要", song_id: 12345 }, summary: "歌曲 12345" },
  { details: { song_name: false, song_id: " 67890 " }, summary: "歌曲 67890" },
  { details: { song_name: { invalid: true }, song_id: "abc-123" }, summary: "歌曲 abc-123" },
  { details: { song_name: 33, song_id: " " }, summary: null },
  { details: { song_id: false }, summary: null },
  { details: { song_id: Infinity }, summary: null },
  { details: { song_id: 0 }, summary: null },
  { details: { song_artist: "孤立歌手" }, summary: null },
  { details: {}, summary: null },
])("uses a single normalized song summary for list, detail and accessible name: $summary", async ({ details, summary, name, artist }) => {
  const user = userEvent.setup();
  mockMediaRows([
    { ...baseTask, request_id: "req-song", capability: "request", state: "succeeded", details, stages: [] },
    { ...baseTask, request_id: "sing-song", capability: "sing", state: "succeeded", details: { ...details, speaker: "pallas" }, stages: [] },
  ]);
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  const requestSummary = summary ?? "点歌";
  const singSummary = summary ?? "翻唱";
  const requestButton = await screen.findByRole("button", { name: `查看详情：点歌 ${requestSummary}` });
  expect(screen.getByRole("button", { name: `查看详情：唱歌 ${singSummary}` })).toBeTruthy();
  await user.click(requestButton);
  const detail = await screen.findByRole("region", { name: "任务详情" });
  expect(within(detail).getByText(`点歌 · ${requestSummary}`, { exact: true })).toBeTruthy();
  expect(within(screen.getByRole("navigation", { name: "切换媒体任务" })).getByText(`唱歌 · ${singSummary}`, { exact: true })).toBeTruthy();
  if (typeof details.song_id === "string" && details.song_id.trim() || typeof details.song_id === "number" && Number.isSafeInteger(details.song_id) && details.song_id > 0) {
    expect(within(detail).getByText("歌曲 ID", { exact: true }).nextElementSibling?.textContent).toBe(String(details.song_id).trim());
  }
  if (name) expect(within(detail).getByText("歌名", { exact: true }).nextElementSibling?.textContent).toBe(name);
  else expect(within(detail).queryByText("歌名", { exact: true })).toBeNull();
  if (artist) expect(within(detail).getByText("歌手", { exact: true }).nextElementSibling?.textContent).toBe(artist);
  else expect(within(detail).queryByText("歌手", { exact: true })).toBeNull();
  expect(within(detail).getByRole("link", { name: "运行日志" }).getAttribute("href")).toBe("/logs?q=req-song");
  await user.click(within(detail).getByRole("button", { name: "复制 ID" }));
  expect(mediaApi.copyTextToClipboard).toHaveBeenCalledWith("req-song");
  await user.click(within(screen.getByRole("navigation", { name: "切换媒体任务" })).getByText(`唱歌 · ${singSummary}`, { exact: true }));
  await waitFor(() => expect(within(detail).getByText(`唱歌 · ${singSummary}`, { exact: true })).toBeTruthy());
  expect(within(detail).getByText("pallas", { exact: true })).toBeTruthy();
});

it("sends the song-name search to the existing list API without fetching per-row details", async () => {
  const item = { ...baseTask, request_id: "search-song", capability: "request", state: "succeeded", details: { song_id: 12345, song_name: "晴天", song_artist: "周杰伦" } };
  mediaApi.fetchMediaTasks.mockImplementation(async params => ({ scope: { bot_id: 10001, group_id: 0 }, state: "all", q: params.q, counts: { all: 1, active: 0 }, items: [item], total: 1, count: 1, offset: 0, limit: 20 }));
  const user = userEvent.setup();
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  expect(await screen.findByText("晴天 - 周杰伦")).toBeTruthy();
  const search = screen.getByPlaceholderText("搜索歌名、歌曲 ID 或任务 ID");
  await user.type(search, "晴天");
  await waitFor(() => expect(mediaApi.fetchMediaTasks).toHaveBeenLastCalledWith(expect.objectContaining({ q: "晴天" })));
  expect(mediaApi.fetchMediaTaskDetail).not.toHaveBeenCalled();
});

it("keeps play, image and voice summaries unchanged even with song metadata", async () => {
  mockMediaRows([
    { ...baseTask, request_id: "play", capability: "play", state: "succeeded", details: { song_name: "晴天", song_artist: "周杰伦", speaker: "pallas" } },
    { ...baseTask, request_id: "draw", capability: "draw", state: "succeeded", details: { song_name: "晴天", prompt_chars: 8 } },
    { ...baseTask, request_id: "tts", capability: "tts", state: "succeeded", details: { song_name: "晴天", text_chars: 12 } },
  ]);
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  expect(await screen.findByText("随机播放 · pallas")).toBeTruthy();
  expect(screen.getByText("8 字提示词")).toBeTruthy();
  expect(screen.getByText("12 字")).toBeTruthy();
  expect(screen.queryByText("晴天 - 周杰伦")).toBeNull();
});

it("uses the shared divider-only task list and separates detail timing and stages", async () => {
  const user = userEvent.setup();
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  const list = await screen.findByRole("list", { name: "媒体任务列表" });
  expect(list.querySelector('[data-task-scope="bot"] svg.lucide-bot')).toBeTruthy();
  expect(list.querySelector('[data-task-scope="private"]')?.textContent).toBe("私聊");
  expect(list.querySelector('[data-task-scope="user"] svg.lucide-user-round')).toBeTruthy();
  expect(list.className).toContain("divide-[var(--surface-divider)]");
  expect(list.className).toContain("ai-task-list-plain");
  expect(list.parentElement?.className).toContain("has-[>.ai-task-list-plain:first-child]:pt-0");
  expect(within(list).getAllByRole("listitem").every(row => row.className.includes("py-3"))).toBe(true);
  expect(list.className.split(" ")).not.toContain("border");
  await user.click(within(list).getByRole("button", { name: "查看详情：唱歌 歌曲 42" }));
  const detail = await screen.findByRole("region", { name: "任务详情" });
  // Geometry and conditional desktop edge are checked in the real-browser layout suite.
  expect(detail.classList.contains("ai-task-detail")).toBe(true);
  expect(detail.closest(".ai-task-detail-workspace")).not.toBeNull();
  expect(within(detail).getByRole("region", { name: "阶段耗时" })).toBeTruthy();
  expect(within(detail).getByRole("region", { name: "任务阶段" })).toBeTruthy();
  const nav = screen.getByRole("navigation", { name: "切换媒体任务" });
  expect(nav.querySelector('[aria-current="true"]')).toBeTruthy();
});


it.each([
  ["local_content_rejected", "本地违禁词拦截"],
  ["content_rejected", "上游内容审核未通过"],
])("links %s to the task error archive", async (reason, label) => {
  mockMediaRows([{ ...baseTask, request_id: "draw-policy", capability: "draw", state: "failed", failure_class: reason, details: {} }]);
  await act(async () => { renderPage("/ai/tasks?tab=media&bot=10001&group=0"); });
  expect(await screen.findByText(label, {}, {timeout: 10000})).toBeTruthy();
  const link = screen.getByRole("link", { name: "查看报错日志" });
  expect(link.getAttribute("href")).toBe("/log-errors?q=draw-policy");
  expect(screen.queryByRole("link", { name: "查看运行日志" })).toBeNull();
});

it("shows server-wide retained media counts, not just the currently displayed page", async () => {
  mediaApi.fetchMediaTasks.mockResolvedValue({
    scope: { bot_id: 10001, group_id: 0 }, state: "all",
    counts: { all: 250, succeeded: 200, active: 15, cancelled: 10, failed: 20, timeout: 3, interrupted: 2 },
    items: [{ ...baseTask, request_id: "summary-1", capability: "sing", state: "succeeded" }],
    total: 250, count: 1, offset: 0, limit: 20,
  });
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  const summary = await screen.findByRole("region", { name: /媒体任务统计/ });
  for (const value of ["250", "200", "15", "25"]) expect(within(summary).getByText(value)).toBeTruthy();
  expect(within(screen.getByRole("list", { name: "媒体任务列表" })).getAllByRole("listitem")).toHaveLength(1);
});

it("shows timed draw retries and explains missing recent text without exposing arbitrary stage data", async () => {
  taskBodySetting.enabled = true;
  const user = userEvent.setup();
  const row = { ...baseTask, request_id: "draw-retry", capability: "draw", state: "succeeded", submitted_at: Date.now()/1000 - 10, details: {}, stages: [
    { event: "stage", detail: "draw_edit", at: 100, status: "started", attempt: 2 },
    { event: "stage", detail: "draw_edit", at: 102.5, status: "completed", attempt: 2 },
    { event: "stage", detail: "SECRET", at: 103, status: "failed" },
  ] };
  mockMediaRows([row]);
  mediaApi.fetchMediaTaskDetail.mockResolvedValue({ ...row, body: null });
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  await user.click(await screen.findByRole("button", { name: "查看详情：画画 生成图片" }));
  const detail = within(await screen.findByRole("region", { name: "任务详情" }));
  expect(await detail.findByText(/本次没有可显示的正文/)).toBeTruthy();
  const history = within(detail.getByRole("region", { name: "任务阶段" }));
  expect(history.getAllByText("参考图编辑")).toHaveLength(1);
  expect(history.getByText("耗时 2.5 秒")).toBeTruthy();
  expect(history.getAllByText("第 2 次")).toHaveLength(1);
  expect(history.queryByText("已开始")).toBeNull();
  expect(history.getByText("完成")).toBeTruthy();
  expect(history.queryByText(/SECRET/)).toBeNull();
});

it("shows one draw row per observed interval, only animates the active unclosed stage, and keeps unmatched history", async () => {
  const user = userEvent.setup();
  const row = {
    ...baseTask, request_id: "draw-live-pairs", capability: "draw", state: "running",
    callback_received_at: null, finished_at: null, delivery_started_at: null, details: {},
    stages: [
      {event:"stage",detail:"draw_edit",status:"started",attempt:1,at:100},
      {event:"stage",detail:"draw_edit",status:"failed",attempt:1,at:102},
      {event:"stage",detail:"draw_edit",status:"completed",attempt:2,at:103},
      {event:"stage",detail:"draw_generation",status:"started",at:104},
      {event:"stage",detail:"draw_download",status:"started",at:105},
    ],
  };
  mockMediaRows([row]);
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  await user.click(await screen.findByRole("button",{name:"查看详情：画画 生成图片"}));
  const detail = within(await screen.findByRole("region",{name:"任务详情"}));
  const history = within(detail.getByRole("region",{name:"任务阶段"}));
  expect(history.getAllByRole("listitem")).toHaveLength(4);
  expect(history.getAllByText("参考图编辑")).toHaveLength(2);
  const failed = history.getByText("耗时 2.0 秒").closest("li")!;
  expect(within(failed).getByText("第 1 次")).toBeTruthy();
  expect(within(failed).getByText("失败")).toBeTruthy();
  expect(failed.getAttribute("data-tone")).toBe("error");
  expect(history.getByText("已开始")).toBeTruthy();
  expect(history.getByText("进行中").classList.contains("status-tone--pending")).toBe(true);
  expect(detail.queryByText("下载生成图片 · 进行中")).toBeNull();
});

it("puts the generated result before supplemental references and closes the open thumbnail on task/scope changes", async () => {
  taskBodySetting.enabled = true;
  const first = {...baseTask, request_id:"draw-ref-first", capability:"draw", state:"succeeded", details:{}};
  const second = {...first, request_id:"draw-ref-second", details:{prompt_chars:12}};
  const body = {
    input_text:"模拟第一任务",expires_at:Date.now()/1000 +3600,
    references:[{name:"角色甲",thumbnail:"data:image/webp;base64,AAAA"}],
  };
  mockMediaRows([first, second]);
  mediaApi.fetchMediaTaskDetail.mockImplementation(async id => id === first.request_id ? {...first,body,generated_image:true}
    : {...second,body:{...body,references:[{name:"角色乙",thumbnail:"data:image/webp;base64,BBBB"}]}});
  renderPage("/ai/tasks?tab=media&bot=10001&group=0&request=draw-ref-first", true);
  const refs = await screen.findByRole("region",{name:"角色参考图"});
  const result = screen.getByRole("region",{name:"绘图结果"});
  expect(result.compareDocumentPosition(refs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  const secondTask = within(screen.getByRole("navigation",{name:"切换媒体任务"})).getByRole("button",{name:/12 字提示词/});
  const scopeButton = screen.getByRole("button",{name:"切换测试群"});
  fireEvent.load(screen.getByAltText("参考图 1 · 角色甲"));
  fireEvent.click(screen.getByRole("button",{name:"放大参考图缩略图 · 角色甲"}));
  expect(screen.getByRole("dialog",{name:/参考图缩略图 · 角色甲/})).toBeTruthy();
  // A route/scope update may occur outside the active modal (browser navigation or a shared selector).
  fireEvent.click(secondTask);
  await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.queryByAltText("参考图 1 · 角色甲")).toBeNull();
  const nextImg = await screen.findByAltText("参考图 1 · 角色乙");
  fireEvent.load(nextImg);
  fireEvent.click(screen.getByRole("button",{name:"放大参考图缩略图 · 角色乙"}));
  expect(screen.getByRole("dialog",{name:/参考图缩略图 · 角色乙/})).toBeTruthy();
  fireEvent.click(scopeButton);
  await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.queryByAltText("参考图 1 · 角色乙")).toBeNull();
});
