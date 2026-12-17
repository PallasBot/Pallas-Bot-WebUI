// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AiObservationScopeProvider } from "@/components/ai/AiObservationScopeContext";
import AiTasksPage from "./AiTasksPage";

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
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

function renderPage(entry: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const rendered = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <AiObservationScopeProvider>
          <AiTasksPage />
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
  expect(within(detail).getByText("进行中")).toBeTruthy();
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
  expect(await screen.findByText("结果已返回，但发送到群聊或私聊失败")).toBeTruthy();

  cleanup();
  renderPage("/ai/tasks?tab=media&bot=bad");
  expect(await screen.findByText("Bot QQ 和群号必须是有效的非负整数；请修正筛选后再查看媒体任务")).toBeTruthy();
  expect(mediaApi.fetchMediaTasks).toHaveBeenCalledTimes(1);
});

it("switches between AI reminders and media tasks while keeping scope", async () => {
  const user = userEvent.setup();
  renderPage("/ai/tasks?tab=media&bot=10001&group=0");
  expect(await screen.findByText("歌曲 42")).toBeTruthy();

  await user.click(screen.getByRole("tab", { name: "AI 提醒" }));
  expect(await screen.findByRole("heading", { name: "Bot 10001 · 私聊" })).toBeTruthy();
  expect(agentApi.fetchAgentTasks).toHaveBeenCalledWith(expect.objectContaining({
    botId: 10001,
    groupId: 0,
  }));
  expect(screen.getByTestId("location").textContent).toBe("/ai/tasks?bot=10001&group=0");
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
  expect(screen.getByRole("link", { name: "相关日志" }).getAttribute("href")).toBe("/logs?q=older-task");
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
