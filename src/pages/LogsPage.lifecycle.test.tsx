// @vitest-environment jsdom
import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import LogsPage from "@/pages/LogsPage";
import LogErrorsPage from "@/pages/LogErrorsPage";
import LogVirtualFeed from "@/components/LogVirtualFeed";
import type { LogEntry } from "@/api/pallasTypes";

const api = vi.hoisted(() => ({ fetchLogs: vi.fn(), openLogsEventSource: vi.fn(), putCommonConfig: vi.fn(), fetchLogErrors: vi.fn(), postLogErrorsCleanup: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: toast }));
const streamAuth = vi.hoisted(() => ({ probe: vi.fn() }));
const clipboard = vi.hoisted(() => ({ copy: vi.fn(async (_text: string) => true) }));

vi.mock("@/api/fullConsole", () => api);
vi.mock("@/api/consoleApi", () => ({
  fetchCommonConfig: vi.fn(async () => ({ fields: [] })),
  putCommonConfig: api.putCommonConfig,
}));
vi.mock("@/utils/consoleStreamAuth", () => ({ probeConsoleStreamUnauthorized: streamAuth.probe }));
vi.mock("@/utils/clipboard", () => ({ copyTextToClipboard: clipboard.copy }));

class StubEventSource {
  static instances: StubEventSource[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;

  constructor(readonly source: string) {
    StubEventSource.instances.push(this);
  }

  close() {
    this.closed = true;
  }

  emit(data: string, lastEventId = "") {
    this.onmessage?.({ data, lastEventId } as MessageEvent);
  }
}

function logs(source: string, sources = ["hub", "work"]) {
  return {
    entries: [{ id: 1, time: "2026-10-03 12:00:00", level: "info", scope: source, message: `${source} response` }],
    lines: [],
    log_sources: sources,
    sharded_logs: true,
    max: 200,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => { resolve = yes; });
  return { promise, resolve };
}

beforeEach(() => {
  vi.clearAllMocks();
  clipboard.copy.mockResolvedValue(true);
  StubEventSource.instances = [];
  sessionStorage.clear();
  streamAuth.probe.mockResolvedValue(false);
  api.putCommonConfig.mockResolvedValue({});
  HTMLElement.prototype.hasPointerCapture ??= () => false;
  HTMLElement.prototype.setPointerCapture ??= () => {};
  HTMLElement.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
  api.openLogsEventSource.mockImplementation((scope: string, source: string) => new StubEventSource(`${scope}:${source}`));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("keeps the pinned log snapshot when a reused ID is filtered or evicted", async () => {
  const user = userEvent.setup();
  const before: LogEntry = { id: 1, time: "2026-10-03 12:00:00", level: "info", scope: "hub", message: "old process log" };
  const after: LogEntry = { ...before, time: "2026-10-03 12:02:00", message: "new process log" };
  const view = render(<LogVirtualFeed rows={[before, after]} followTail={false} />);
  await user.click(screen.getByRole("button", { name: /old process log/ }));
  expect(view.container.querySelector(".log-virtual-feed__detail-body")?.textContent).toBe(before.message);

  view.rerender(<LogVirtualFeed rows={[after]} followTail={false} />);
  expect(view.container.querySelector(".log-virtual-feed__detail-body")?.textContent).toBe(before.message);
  expect(view.container.querySelector(".log-line--virtual-pinned")).toBeNull();
  await user.click(screen.getByRole("button", { name: "复制整行日志" }));
  await waitFor(() => expect(clipboard.copy).toHaveBeenCalledTimes(1));
  expect(clipboard.copy.mock.calls[0][0]).toContain(before.message);
  expect(clipboard.copy.mock.calls[0][0]).not.toContain(after.message);
  await user.click(screen.getByRole("button", { name: "取消固定" }));
  expect(view.container.querySelector(".log-virtual-feed__detail-body")).toBeNull();
});

it("keeps a pinned log updated when its continuation is appended", async () => {
  const user = userEvent.setup();
  const before: LogEntry = {
    id: 8,
    time: "2026-10-03 12:00:00",
    level: "error",
    scope: "hub",
    message: "Traceback (most recent call last):",
  };
  const after: LogEntry = {
    ...before,
    message: `${before.message}\n  File \"app.py\", line 8, in run`,
  };
  const view = render(<LogVirtualFeed rows={[before]} followTail={false} />);
  await user.click(screen.getByRole("button", { name: /Traceback/ }));

  view.rerender(<LogVirtualFeed rows={[after]} followTail={false} />);

  expect(view.container.querySelector(".log-virtual-feed__detail-body")?.textContent).toBe(after.message);
  expect(view.container.querySelector(".log-line--virtual-pinned")).not.toBeNull();
});

it("loads history once and polls only while SSE is offline", async () => {
  vi.useFakeTimers();
  api.fetchLogs.mockResolvedValue(logs("hub"));
  await act(async () => { render(<StrictMode><MemoryRouter><LogsPage /></MemoryRouter></StrictMode>); });
  expect(api.fetchLogs).toHaveBeenCalledTimes(1);
  const stream = StubEventSource.instances.at(-1)!;
  act(() => stream.onopen?.());
  await act(() => vi.advanceTimersByTimeAsync(16_000));
  expect(api.fetchLogs).toHaveBeenCalledTimes(1);
  await act(async () => stream.onerror?.());
  await act(() => vi.advanceTimersByTimeAsync(8000));
  expect(api.fetchLogs).toHaveBeenCalledTimes(2);
  act(() => StubEventSource.instances.at(-1)?.onopen?.());
  await act(() => vi.advanceTimersByTimeAsync(8000));
  expect(api.fetchLogs).toHaveBeenCalledTimes(2);
});

it("keeps the selected source when an older HTTP response arrives late", async () => {
  const user = userEvent.setup();
  const oldHub = deferred<ReturnType<typeof logs>>();
  let hubCalls = 0;
  api.fetchLogs.mockImplementation((_n: number, _scope: string, source: string) => {
    if (source === "work") return Promise.resolve(logs("work"));
    hubCalls += 1;
    return hubCalls === 2 ? oldHub.promise : Promise.resolve(logs("hub"));
  });

  render(<MemoryRouter><LogsPage /></MemoryRouter>);
  await screen.findByText("hub response");
  await user.click(screen.getByRole("button", { name: /^筛选/ }));
  fireEvent.change(screen.getByLabelText("拉取条数"), { target: { value: "300" } });
  await waitFor(() => expect(hubCalls).toBe(2));
  await user.click(screen.getByRole("combobox", { name: "日志来源" }));
  await user.click(screen.getByRole("option", { name: "work aux" }));
  await screen.findByText("work response");

  oldHub.resolve({ ...logs("hub"), log_sources: ["hub", "stale-source"] });
  await waitFor(() => expect(screen.queryByRole("option", { name: "stale-source" })).toBeNull());
  await user.click(screen.getByRole("combobox", { name: "日志来源" }));
  expect(screen.getByRole("option", { name: "work aux" })).toBeTruthy();
});

it("shows the common-config application result after changing the runtime log level", async () => {
  const user = userEvent.setup();
  api.fetchLogs.mockResolvedValue(logs("hub"));
  api.putCommonConfig.mockResolvedValue({
    application: { saved: true, runtime_status: "applied" },
  });
  render(<MemoryRouter><LogsPage /></MemoryRouter>);

  await user.click(await screen.findByRole("combobox", { name: "运行级别" }, { timeout: 10000 }));
  await user.click(screen.getByRole("option", { name: "DEBUG" }));

  await waitFor(() => expect(toast).toHaveBeenCalledWith("运行级别设置已保存为 DEBUG，已生效", "ok"));
  expect(screen.queryByText("运行级别设置已保存为 DEBUG，已生效")).toBeNull();
});

it("ignores ready, malformed, and already-consumed SSE event IDs", async () => {
  api.fetchLogs.mockImplementation((_n: number, _scope: string, source: string) => Promise.resolve(logs(source || "hub")));
  render(<MemoryRouter><LogsPage /></MemoryRouter>);
  await screen.findByText(/(?:hub|work) response/);
  await waitFor(() => expect(StubEventSource.instances.length).toBeGreaterThan(0));
  const stream = StubEventSource.instances.at(-1)!;
  const source = stream.source.split(":").at(-1)!;
  const row = { id: 42, time: "2026-10-03 12:01:00", level: "info", scope: source, message: "duplicate-safe" };

  stream.emit(JSON.stringify({ type: "ready" }));
  stream.emit("{");
  stream.emit(JSON.stringify(row), "42");
  stream.emit(JSON.stringify(row), "42");

  await screen.findByText(/实时新增 1(?= ·|$)/);
  expect(screen.queryByText(/实时新增 2(?= ·|$)/)).toBeNull();
  expect(sessionStorage.getItem(`pallas:logs:last-event-id:all:${source}`)).toBe("42");
});

it("accepts out-of-order and reused IDs with new content while suppressing exact duplicates", async () => {
  api.fetchLogs.mockImplementation((_n: number, _scope: string, source: string) => Promise.resolve(logs(source || "hub")));
  render(<MemoryRouter><LogsPage /></MemoryRouter>);
  await screen.findByText(/(?:hub|work) response/);
  await waitFor(() => expect(StubEventSource.instances.length).toBeGreaterThan(0));
  const stream = StubEventSource.instances.at(-1)!;
  const source = stream.source.split(":").at(-1)!;
  const row = (id: number, message: string) => ({
    id,
    time: "2026-10-03 12:01:00",
    level: "info",
    scope: source,
    message,
  });

  stream.emit(JSON.stringify(row(42, "event 42")), "42");
  stream.emit(JSON.stringify(row(41, "event 41")), "41");
  stream.emit(JSON.stringify(row(42, "event 42")), "42");
  stream.emit(JSON.stringify(row(41, "reused event 41")), "41");

  await screen.findByText(/实时新增 3(?= ·|$)/);
  expect(screen.queryByText(/实时新增 4(?= ·|$)/)).toBeNull();
  expect(sessionStorage.getItem(`pallas:logs:last-event-id:all:${source}`)).toBe("41");
});

it("ignores an old stream callback after a source switch and closes both streams on navigation away", async () => {
  const user = userEvent.setup();
  api.fetchLogs.mockImplementation((_n: number, _scope: string, source: string) => Promise.resolve(logs(source || "hub")));
  const view = render(<MemoryRouter><LogsPage /></MemoryRouter>);
  await screen.findByText(/(?:hub|work) response/);
  await user.click(screen.getByRole("button", { name: /^筛选/ }));
  const sourceTrigger = screen.getByRole("combobox", { name: "日志来源" });
  const initialSource = sourceTrigger.textContent?.includes("work aux") ? "work" : "hub";
  const oldStream = StubEventSource.instances.at(-1)!;
  const nextSource = initialSource === "hub" ? "work" : "hub";

  await user.click(screen.getByRole("combobox", { name: "日志来源" }));
  await user.click(screen.getByRole("option", { name: nextSource === "work" ? "work aux" : "主进程" }));
  await screen.findByText(`${nextSource} response`);
  const currentStream = StubEventSource.instances.at(-1)!;
  expect(oldStream.closed).toBe(true);

  oldStream.emit(JSON.stringify({ id: 999, time: "2026-10-03 12:01:00", level: "error", scope: initialSource, message: "late source" }), "999");
  expect(sessionStorage.getItem(`pallas:logs:last-event-id:all:${initialSource}`)).toBeNull();

  view.unmount();
  expect(currentStream.closed).toBe(true);
});

it("accepts new log IDs after the server restarts and resets its sequence", async () => {
  api.fetchLogs.mockImplementation((_n: number, _scope: string, source: string) => Promise.resolve(logs(source || "hub")));
  render(<MemoryRouter><LogsPage /></MemoryRouter>);
  await screen.findByText(/(?:hub|work) response/);
  await waitFor(() => expect(StubEventSource.instances.length).toBeGreaterThan(0));
  const stream = StubEventSource.instances.at(-1)!;
  const source = stream.source.split(":").at(-1)!;
  stream.emit(JSON.stringify({ id: 9000, time: "2026-10-03 12:01:00", level: "info", scope: source, message: "before restart" }), "9000");
  await screen.findByText("before restart");
  stream.emit(JSON.stringify({ type: "ready" }));
  stream.emit(JSON.stringify({ id: 1, time: "2026-10-03 12:02:00", level: "info", scope: source, message: "after restart" }), "1");
  await screen.findByText("after restart");
  expect(sessionStorage.getItem(`pallas:logs:last-event-id:all:${source}`)).toBe("1");
});

it("resumes through a real reconnect after the server resets its event sequence", async () => {
  api.fetchLogs.mockImplementation((_n: number, _scope: string, source: string) => Promise.resolve(logs(source || "hub")));
  render(<MemoryRouter><LogsPage /></MemoryRouter>);
  await screen.findByText(/(?:hub|work) response/);
  await waitFor(() => expect(StubEventSource.instances.length).toBeGreaterThan(0));
  const oldStream = StubEventSource.instances.at(-1)!;
  const source = oldStream.source.split(":").at(-1)!;
  const oldRow = { id: 9000, time: "2026-10-03 12:01:00", level: "info", scope: source, message: "before restart" };
  oldStream.emit(JSON.stringify(oldRow), "9000");
  await screen.findByText("before restart");

  const setTimeoutSpy = vi.spyOn(window, "setTimeout");
  try {
    await act(async () => {
      oldStream.onerror?.();
      await Promise.resolve();
    });
    await waitFor(() => expect(setTimeoutSpy.mock.calls.some(([, delay]) => delay === 3000)).toBe(true));
    const reconnectIndex = setTimeoutSpy.mock.calls.findIndex(([, delay]) => delay === 3000);
    const reconnectTimer = setTimeoutSpy.mock.results[reconnectIndex].value as number;
    const reconnect = setTimeoutSpy.mock.calls[reconnectIndex][0] as () => void;
    window.clearTimeout(reconnectTimer);
    await act(async () => reconnect());

    expect(oldStream.closed).toBe(true);
    expect(StubEventSource.instances).toHaveLength(2);
    const newStream = StubEventSource.instances.at(-1)!;
    newStream.emit(JSON.stringify({ type: "ready" }));
    expect(sessionStorage.getItem(`pallas:logs:last-event-id:all:${source}`)).toBe("9000");
    newStream.emit(JSON.stringify(oldRow), "9000");
    await screen.findByText(/实时新增 1(?= ·|$)/);
    newStream.emit(JSON.stringify({
      id: 1,
      time: "2026-10-03 12:02:00",
      level: "info",
      scope: source,
      message: "after reconnect restart",
    }), "1");
    await screen.findByText("after reconnect restart");
    expect(sessionStorage.getItem(`pallas:logs:last-event-id:all:${source}`)).toBe("1");
  } finally {
    setTimeoutSpy.mockRestore();
  }
});

it("opens matching diagnostics across sources and restores the ordinary log view when cleared", async () => {
  const user = userEvent.setup();
  api.fetchLogs.mockResolvedValue({
    ...logs("all"),
    entries: [
      { id: 21, time: "2026-12-16T06:43:59Z", level: "error", scope: "worker-1/update_api", message: "匹配：WebUI 更新失败" },
      { id: 22, time: "2026-12-16T06:20:00Z", level: "error", scope: "hub/update_api", message: "过早：WebUI 更新失败" },
      { id: 23, time: "2026-12-16T06:44:00Z", level: "warn", scope: "hub/webui_auto_update", message: "无关：自动更新失败" },
    ],
  });
  const at = new Date("2026-12-16T06:44:00Z").getTime() / 1000;
  render(<MemoryRouter initialEntries={[`/logs?diagnostic=webui&at=${at}`]}><LogsPage /></MemoryRouter>);
  expect(await screen.findByText("WebUI 更新相关日志")).not.toBeNull();
  expect(await screen.findByText("匹配：WebUI 更新失败")).not.toBeNull();
  expect(screen.queryByText("过早：WebUI 更新失败")).toBeNull();
  expect(screen.queryByText("无关：自动更新失败")).toBeNull();
  expect(api.openLogsEventSource.mock.calls.some(([scope, source]) => scope === "all" && source === "all")).toBe(true);
  await user.click(screen.getByRole("link", { name: "退出诊断筛选" }));
  await waitFor(() => expect(screen.queryByText("WebUI 更新相关日志")).toBeNull());
});


it("opens the error archive from the log actions toolbar and provides a return action", async () => {
  const user = userEvent.setup();
  api.fetchLogs.mockResolvedValue(logs("hub"));
  api.fetchLogErrors.mockResolvedValue({ log_error_log: [] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/logs"]}>
        <Routes>
          <Route path="/logs" element={<LogsPage />} />
          <Route path="/log-errors" element={<LogErrorsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
  const archive = await screen.findByRole("link", { name: "日志报错" });
  expect(archive.closest(".console-hub-page__chrome-row")).toBeTruthy();
  expect(archive.parentElement?.contains(screen.getByRole("button", { name: "导出" }))).toBe(true);
  expect(archive.parentElement?.contains(screen.getByRole("button", { name: /^筛选/ }))).toBe(true);
  expect(archive.closest("header")).toBeNull();
  expect(archive.getAttribute("href")).toBe("/log-errors");
  await user.click(archive);
  expect(await screen.findByRole("heading", { name: "日志报错" })).toBeTruthy();
  const back = screen.getByRole("link", { name: "运行日志" });
  expect(back.closest("header")).toBeTruthy();
  await user.click(back);
  expect(await screen.findByRole("heading", { name: "运行日志" })).toBeTruthy();
});

it("opens a task error archive entry from a task id query and expands the match", async () => {
  const user = userEvent.setup();
  api.fetchLogErrors.mockResolvedValue({
    log_error_log: [{
      at: 1797403430, plugin: "log", exc_type: "Error", message: "其他错误", traceback: "",
    }, {
      at: 1797403440,
      plugin: "task/media",
      exc_type: "TaskError",
      message: "媒体任务 · sing失败 [任务 req-task-1]：timeout",
      traceback: "任务类型：[媒体任务 · sing]\n任务 ID：[req-task-1]",
    }],
  });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/log-errors?q=req-task-1"]}>
        <Routes>
          <Route path="/log-errors" element={<LogErrorsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(await screen.findByRole("heading", { name: "日志报错" })).toBeTruthy();
  const search = screen.getByRole("searchbox", { name: "搜索报错" }) as HTMLInputElement;
  expect(search.value).toBe("req-task-1");
  expect(await screen.findByText("匹配 1 条 · 本次显示 2 条（最多 120 条）")).toBeTruthy();
  expect(await screen.findByText(/任务 ID：\[req-task-1\]/)).toBeTruthy();
  expect(screen.getByText("媒体任务")).toBeTruthy();
  expect(api.fetchLogErrors).toHaveBeenCalledWith("all", expect.objectContaining({ q: "req-task-1" }));
  expect(screen.queryByText("其他错误")).toBeNull();
  await user.click(screen.getByRole("button", { name: "清除搜索" }));
  expect(search.value).toBe("");
  expect(document.activeElement).toBe(search);
  expect(await screen.findByText("其他错误")).toBeTruthy();
  expect(api.fetchLogErrors).toHaveBeenCalledWith("all", expect.objectContaining({ q: "" }));
  expect(api.postLogErrorsCleanup).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "删除全部报错" })).toBeTruthy();
});

it("opens a task-linked search in all log sources instead of showing unrelated rows", async () => {
  api.fetchLogs.mockResolvedValue({
    ...logs("all"),
    entries: [
      { id: 30, time: "2026-12-16T06:43:59Z", level: "info", scope: "work", message: "task req-media-123 finished" },
      { id: 31, time: "2026-12-16T06:44:00Z", level: "info", scope: "hub", message: "another task finished" },
    ],
  });
  render(<MemoryRouter initialEntries={["/logs?q=req-media-123"]}><LogsPage /></MemoryRouter>);
  expect(await screen.findByRole("button", { name: /task req-media-123 finished/ })).toBeTruthy();
  expect(screen.getByText(/显示 1 条/)).toBeTruthy();
  expect(screen.queryByText("another task finished")).toBeNull();
  expect(api.fetchLogs.mock.calls.some(([, , source]) => source === undefined)).toBe(true);
});

it("clears an unmatched runtime log filter and returns focus to the search field", async () => {
  const user = userEvent.setup();
  api.fetchLogs.mockResolvedValue(logs("hub"));
  render(<MemoryRouter initialEntries={["/logs?q=req-missing"]}><LogsPage /></MemoryRouter>);

  await user.click(await screen.findByRole("button", { name: "清除筛选" }));
  expect(await screen.findByText("hub response")).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole("searchbox", { name: "搜索日志" }));
});

it("offers a task error archive lookup when the recent runtime log search is empty", async () => {
  const user = userEvent.setup();
  api.fetchLogs.mockResolvedValue({ ...logs("all"), entries: [{ id: 1, time: "2026-12-23 12:00:00", level: "info", scope: "hub", message: "unrelated" }] });
  api.fetchLogErrors.mockResolvedValue({ log_error_log: [{ at: 1797403440, plugin: "task/media", exc_type: "TaskError", message: "task req-old content_rejected", traceback: "" }] });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[{ pathname: "/logs", search: "?q=req-old", state: { returnToTask: "/ai/tasks?tab=media&request=req-old" } }]}>
        <Routes>
          <Route path="/logs" element={<LogsPage />} />
          <Route path="/log-errors" element={<LogErrorsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const archive = await screen.findByRole("link", { name: "查找报错归档" });
  expect(archive.getAttribute("href")).toBe("/log-errors?q=req-old");
  await user.click(archive);
  expect(await screen.findByText("task req-old content_rejected")).toBeTruthy();
  expect(screen.getByRole("link", { name: "返回任务" }).getAttribute("href")).toBe("/ai/tasks?tab=media&request=req-old");

  // An archive may have expired or predate task failure collection.
  api.fetchLogErrors.mockResolvedValue({ log_error_log: [] });
  await user.click(screen.getByRole("button", { name: "刷新" }));
  expect(await screen.findByText(/未找到保留的任务报错/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "清除筛选" }));
  expect((screen.getByRole("searchbox", { name: "搜索报错" }) as HTMLInputElement).value).toBe("");
  expect(screen.getByRole("link", { name: "返回任务" })).toBeTruthy();
});

it("returns from a task-linked error archive to the exact selected task after clearing search", async () => {
  const user = userEvent.setup();
  api.fetchLogErrors.mockResolvedValue({ log_error_log: [{ at: 1797403440, plugin: "task/media", exc_type: "TaskError", message: "task req-42", traceback: "" }] });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[{ pathname: "/log-errors", search: "?q=req-42", state: { returnToTask: "/tasks/?tab=media&bot=42&request=req-42#detail" } }]}>
        <Routes>
          <Route path="/log-errors" element={<LogErrorsPage />} />
          <Route path="/tasks" element={<h1>任务已返回</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(await screen.findByText("task req-42")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "清除搜索" }));
  const back = screen.getByRole("link", { name: "返回任务" });
  expect(back.getAttribute("href")).toBe("/tasks/?tab=media&bot=42&request=req-42#detail");
  expect(screen.queryByRole("link", { name: "运行日志" })).toBeNull();
  await user.click(back);
  expect(await screen.findByText("任务已返回")).toBeTruthy();
});

it("copies full diagnostic entries but never out-of-filter logs", async () => {
  const user = userEvent.setup();
  api.fetchLogs.mockResolvedValue({
    ...logs("all"),
    entries: [
      { id: 21, time: "2026-12-16T06:43:59Z", level: "error", scope: "worker-1/update_api", message: "匹配：WebUI 更新失败\n  File trace.py\nResponseNotRead: full trace" },
      { id: 22, time: "2026-12-16T06:20:00Z", level: "error", scope: "hub/update_api", message: "过早：WebUI 更新失败" },
      { id: 23, time: "2026-12-16T06:44:00Z", level: "warn", scope: "hub/webui_auto_update", message: "无关：自动更新失败" },
    ],
  });
  const at = new Date("2026-12-16T06:44:00Z").getTime() / 1000;
  render(<MemoryRouter initialEntries={[`/logs?diagnostic=webui&at=${at}`]}><LogsPage /></MemoryRouter>);
  await screen.findByText(/匹配：WebUI 更新失败/);
  await user.click(screen.getByRole("button", { name: "复制当前筛选日志" }));
  await waitFor(() => expect(clipboard.copy).toHaveBeenCalledTimes(1));
  expect(clipboard.copy.mock.calls[0][0]).toContain("[worker-1/update_api]");
  expect(clipboard.copy.mock.calls[0][0]).toContain("  File trace.py\nResponseNotRead: full trace");
  expect(clipboard.copy.mock.calls[0][0]).not.toContain("过早");
  expect(clipboard.copy.mock.calls[0][0]).not.toContain("无关");
  expect(toast).toHaveBeenCalledWith("已复制 1 条日志", "ok");
  await user.type(screen.getByRole("searchbox", { name: "搜索日志" }), "not found");
  expect(screen.getByRole("button", { name: "复制当前筛选日志" })).toHaveProperty("disabled", true);
});

it("copies only matching raw lines and reports clipboard failures", async () => {
  const user = userEvent.setup();
  api.fetchLogs.mockResolvedValue({
    ...logs("hub"),
    lines: ["[hub] 2026-10-03 12:00:00 unrelated", "[hub] 2026-10-03 12:01:00 matching line"],
  });
  render(<MemoryRouter><LogsPage /></MemoryRouter>);
  await user.click(await screen.findByRole("combobox", { name: "日志视图" }));
  await user.click(screen.getByRole("option", { name: "原始行" }));
  await user.type(screen.getByRole("searchbox", { name: "搜索日志" }), "matching line");
  clipboard.copy.mockResolvedValueOnce(false);
  await user.click(screen.getByRole("button", { name: "复制当前筛选日志" }));
  await waitFor(() => expect(clipboard.copy).toHaveBeenCalledTimes(1));
  expect(clipboard.copy.mock.calls[0][0]).toContain("matching line");
  expect(clipboard.copy.mock.calls[0][0]).not.toContain("unrelated");
  expect(toast).toHaveBeenCalledWith("复制日志失败，可使用导出", "err");
});

it("copies a single multiline log without opening its pinned detail", async () => {
  const user = userEvent.setup();
  const row: LogEntry = {
    id: 2, time: "2026-10-03 12:00:00", level: "error", scope: "hub",
    message: "Traceback\n  File line.py\nfull message",
  };
  const view = render(<LogVirtualFeed rows={[row]} followTail={false} />);
  await user.click(screen.getByRole("button", { name: "复制此条日志" }));
  expect(clipboard.copy).toHaveBeenCalledWith("[2026-10-03 12:00:00] [error] [hub] Traceback\n  File line.py\nfull message");
  expect(view.container.querySelector(".log-virtual-feed__detail-body")).toBeNull();
  expect(toast).toHaveBeenCalledWith("日志已复制", "ok");
});

it("groups matching errors after filtering and copies the selected occurrence", async () => {
  const user = userEvent.setup();
  const row = { plugin: "work/voice", exc_type: "TimeoutError", message: "请求超时" };
  api.fetchLogErrors.mockResolvedValue({ log_error_log: [
    { ...row, at: 100, traceback: "first trace" },
    { ...row, at: 101, plugin: "work/draw", traceback: "different module" },
    { ...row, at: 102, traceback: "last trace" },
  ] });
  render(<QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={["/log-errors"]}><LogErrorsPage /></MemoryRouter>
  </QueryClientProvider>);
  expect(await screen.findAllByRole("article")).toHaveLength(3);
  await user.click(screen.getByRole("tab", { name: /合并重复/ }));
  expect(screen.getAllByRole("article")).toHaveLength(2);
  await user.click(screen.getByRole("button", { name: /2 次/ }));
  expect(screen.getByText("last trace")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "更早一次" }));
  await user.click(screen.getByRole("button", { name: "复制堆栈" }));
  expect(clipboard.copy).toHaveBeenLastCalledWith("first trace");
  await user.type(screen.getByRole("searchbox", { name: "搜索报错" }), "different");
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(screen.queryByText("first trace")).toBeNull();
  expect(api.postLogErrorsCleanup).not.toHaveBeenCalled();
});

it("keeps summaries selectable and matches displayed source labels in archive searches", async () => {
  const user = userEvent.setup();
  const rows = [
    { at: 100, plugin: "voice", exc_type: "TimeoutError", message: "主服务超时", traceback: "" },
    { at: 101, plugin: "work/voice", exc_type: "TimeoutError", message: "工作服务超时", traceback: "" },
  ];
  api.fetchLogErrors.mockImplementation(async (_, { q }) => ({ log_error_log: q ? [] : rows }));
  render(<QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={["/log-errors?q=Bot+主进程"]}><LogErrorsPage /></MemoryRouter>
  </QueryClientProvider>);
  await screen.findByText("主服务超时");
  expect(api.fetchLogErrors).toHaveBeenCalledWith("all", expect.objectContaining({ q: "" }));
  expect(screen.getAllByRole("article")).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: /TimeoutError/ }));
  expect(screen.getByText("主服务超时").closest("button")).toBeNull();
  expect(screen.queryByText("工作服务超时")).toBeNull();
});
