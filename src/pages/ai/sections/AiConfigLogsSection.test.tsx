// @vitest-environment jsdom
import { act, cleanup, fireEvent, getDefaultNormalizer, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AxiosError } from "axios";
import AiConfigLogsSection from "./AiConfigLogsSection";
import { AiObservationChromeProvider, useAiObservationChromeSlots } from "@/components/ai/AiObservationChromeContext";
import { mediaLogRecord } from "./mediaRuntimeLogs";
import { MEDIA_LOG_BATCH_MS } from "./useMediaLogStream";

const api = vi.hoisted(() => ({ history: vi.fn(), open: vi.fn(), probe: vi.fn(), copy: vi.fn(async () => true), toast: vi.fn() }));
vi.mock("@/api/console", () => ({ fetchAiExtensionLogs: api.history, openAiExtensionLogsEventSource: api.open }));
vi.mock("@/utils/consoleStreamAuth", () => ({ probeConsoleStreamUnauthorized: api.probe }));
vi.mock("@/utils/clipboard", () => ({ copyTextToClipboard: api.copy }));
vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: api.toast }));

class Stream {
  static instances: Stream[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  onopen: (() => void) | null = null;
  close = vi.fn();
  constructor(readonly kind: string, readonly cursor?: number) { Stream.instances.push(this); }
  emit(payload: unknown, lastEventId = "") {
    this.onmessage?.({ data: JSON.stringify(payload), lastEventId } as MessageEvent);
  }
  ready(source: "local" | "remote" = "local", path = "/logs/app.log") {
    this.emit({ type: "ready", kind: this.kind, source, path });
  }
  line(line: string, lastEventId = "", level?: string) {
    this.emit({ type: "line", kind: this.kind, line, level }, lastEventId);
  }
}

const exactLogText = { normalizer: getDefaultNormalizer({ collapseWhitespace: false, trim: false }) };

function ChromeSlot() {
  const slots = useAiObservationChromeSlots();
  return <>{slots.middle}<button onClick={() => slots.onRefresh?.()}>刷新测试</button></>;
}

function renderPage(kind = "uvicorn") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[`/ai/logs?kind=${kind}`]}>
    <AiObservationChromeProvider><ChromeSlot /><AiConfigLogsSection /></AiObservationChromeProvider>
  </MemoryRouter></QueryClientProvider>);
}

function statusError(status: number) {
  return new AxiosError("test", undefined, undefined, undefined, { status } as never);
}

async function select(name: string, option: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole("combobox", { name }));
  await user.click(await screen.findByRole("option", { name: option }));
}

async function startLive() {
  fireEvent.click(screen.getByRole("button", { name: "实时跟随" }));
  await waitFor(() => expect(Stream.instances.length).toBeGreaterThan(0));
  return Stream.instances.at(-1)!;
}

beforeEach(() => {
  vi.clearAllMocks();
  Stream.instances = [];
  api.history.mockResolvedValue({ lines: [], source: "local" });
  api.open.mockImplementation((kind: string, cursor?: number) => new Stream(kind, cursor));
  api.probe.mockResolvedValue(false);
  api.copy.mockResolvedValue(true);
  HTMLElement.prototype.hasPointerCapture ??= () => false;
  HTMLElement.prototype.setPointerCapture ??= () => {};
  HTMLElement.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("recognizes common log headers and structured levels, never body vocabularies", () => {
  const cases: [string, unknown, string][] = [
    ["12-18 09:30:00 [INFO    ] {ai.api} task error counted", undefined, "other"],
    ["12-18 09:30:00 [WARNING ] {ai.task} with INFO in body", undefined, "warning"],
    ["2026-12-18 09:30:00.123 | ERROR | ai.task - failed", undefined, "error"],
    ["[2026-12-18 09:30:00,123: WARNING/ForkPoolWorker-1] failed", undefined, "warning"],
    ["ERROR:    uvicorn failed", undefined, "error"],
    ["[CRITICAL] failed", undefined, "error"],
    ["Traceback (most recent call last): ERROR", undefined, "other"],
    ["some ERROR in body", undefined, "other"],
    ["\x1b[31m12-18 09:30:00 [ERROR   ]\x1b[0m {ai} failed", undefined, "error"],
    ["ERROR:    body", "info", "other"],
    ["normal body", "warning", "warning"],
    ["ERROR:    body", "unknown", "other"],
  ];
  for (const [text, level, severity] of cases) {
    expect(mediaLogRecord(text, level)).toEqual({ text, severity });
  }
});

it("filters by header and literal keyword, highlights safely and copies exactly the matched lines", async () => {
  const expected = "12-18 09:30:00 [ERROR   ] {ai.task} [ID.A+1] <img onerror=alert(1)>";
  api.history.mockResolvedValue({ source: "local", lines: [
    "12-18 09:30:00 [INFO    ] {ai.api} error [ID.A+1]",
    expected, "WARNING:  unrelated", "ERROR:  [IDxAAA1]",
  ] });
  const view = renderPage();
  await screen.findByText(expected, exactLogText);
  const search = screen.getByRole("searchbox", { name: "搜索日志" });
  fireEvent.change(search, { target: { value: "[id.a+1]" } });
  await select("日志级别", "仅错误");
  expect(within(screen.getByLabelText("日志正文")).queryAllByText(/error \[ID/i)).toHaveLength(0);
  expect(view.container.querySelector("mark")?.textContent).toBe("[ID.A+1]");
  expect(view.container.querySelector("img")).toBeNull();
  expect(screen.getByLabelText("日志正文").textContent).toBe(expected);
  fireEvent.click(screen.getByRole("button", { name: "复制结果" }));
  await waitFor(() => expect(api.copy).toHaveBeenCalledWith(expected));
  fireEvent.change(search, { target: { value: "not-present" } });
  expect(screen.getByText("没有匹配的日志，试试切换级别或清空搜索")).toBeTruthy();
  expect((screen.getByRole("button", { name: "复制结果" }) as HTMLButtonElement).disabled).toBe(true);
});

it("keeps the last successful same-source history on a failed refresh, distinguishes unsupported fast on old Bot", async () => {
  api.history.mockResolvedValueOnce({ lines: ["INFO:  saved"], source: "local" });
  renderPage();
  await screen.findByText("INFO:  saved", exactLogText);
  api.history.mockResolvedValueOnce({ error: "opaque diagnostic", code: "auth_failed", retryable: false });
  fireEvent.click(screen.getByRole("button", { name: "刷新测试" }));
  await screen.findByText("刷新失败，仍显示上次读取的日志");
  expect(screen.getByText("媒体服务鉴权失败，请核对连接密钥")).toBeTruthy();
  expect(screen.getByText("INFO:  saved", exactLogText)).toBeTruthy();
  api.history.mockRejectedValueOnce(statusError(422));
  await select("日志种类", "快速队列");
  expect(await screen.findByText("当前 Bot 版本不支持快速队列日志，请更新 Bot；其他来源仍可使用")).toBeTruthy();
  expect(screen.queryByText("INFO:  saved", exactLogText)).toBeNull();
  expect(screen.queryByText(/Docker 部署/)).toBeNull();
});

it("keeps a single current stream, batches 2000 lines, and ignores old streams and gap notices in copy", async () => {
  renderPage();
  const old = await startLive();
  act(() => { old.ready("remote"); old.line("old source"); });
  await select("日志种类", "快速队列");
  expect(old.close).toHaveBeenCalled();
  const current = Stream.instances.at(-1)!;
  expect(current.kind).toBe("celery-fast");
  act(() => {
    old.line("old source late");
    current.ready("remote");
    current.emit({ type: "warning", code: "window_gap", message: "fake warning body" });
    for (let i = 0; i < 2050; i++) current.line(`INFO:  line ${i}`);
  });
  expect(screen.queryByText("INFO:  line 2049", exactLogText)).toBeNull();
  await screen.findByText("INFO:  line 2049", exactLogText);
  const output = screen.getByLabelText("日志正文");
  expect(output.children.length).toBe(2000);
  expect(output.children[0].textContent).toBe("INFO:  line 50");
  expect(output.textContent).not.toContain("old source");
  expect(output.textContent).not.toContain("fake warning body");
  expect(screen.getByText("远端日志窗口未重合，期间可能遗漏日志")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "复制结果" }));
  await waitFor(() => expect(api.copy).toHaveBeenCalledWith(Array.from({ length: 2000 }, (_, i) => `INFO:  line ${i + 50}`).join("\n")));
  fireEvent.click(screen.getByRole("button", { name: "停止跟随" }));
  expect(current.close).toHaveBeenCalled();
});

it("ignores a late unauthorized probe from an old stream and stops on a terminal error", async () => {
  renderPage();
  const old = await startLive();
  let resolve!: (value: boolean) => void;
  api.probe.mockReturnValueOnce(new Promise<boolean>(yes => { resolve = yes; }));
  act(() => old.onerror?.());
  await select("日志种类", "快速队列");
  const current = Stream.instances.at(-1)!;
  act(() => { current.ready("remote"); current.line("INFO:  fast"); });
  await act(async () => { resolve(true); });
  await screen.findByText("INFO:  fast", exactLogText);
  expect(current.close).not.toHaveBeenCalled();
  act(() => current.emit({ type: "error", code: "auth_failed", retryable: false }));
  expect(current.close).toHaveBeenCalled();
  expect(screen.getByText("媒体服务鉴权失败，请核对连接密钥")).toBeTruthy();
  expect(screen.getByText("INFO:  fast", exactLogText)).toBeTruthy();
  expect(Stream.instances).toHaveLength(2);
});

it("reconnects local streams using the latest event id, clears transient errors on readiness and closes on unmount", async () => {
  const view = renderPage();
  const first = await startLive();
  act(() => { first.ready(); first.line("INFO:  retained", "42"); first.onerror?.(); });
  await screen.findByText("日志的实时连接已中断，正在尝试重连");
  fireEvent.click(screen.getByRole("button", { name: "重新连接" }));
  const next = Stream.instances.at(-1)!;
  expect(next.cursor).toBe(42);
  act(() => { next.ready(); next.line("INFO:  resumed", "60"); });
  await screen.findByText("INFO:  resumed", exactLogText);
  expect(screen.getByText("INFO:  retained", exactLogText)).toBeTruthy();
  expect(screen.queryByText(/连接已中断/)).toBeNull();
  view.unmount();
  expect(next.close).toHaveBeenCalled();
});

it("classifies hidden EventSource HTTP errors via auth probe and history fallback", async () => {
  renderPage("celery-fast");
  const first = await startLive();
  api.history.mockRejectedValueOnce(statusError(422));
  act(() => first.onerror?.());
  expect(await screen.findByText(/当前 Bot 版本不支持快速队列日志/)).toBeTruthy();
  expect(first.close).toHaveBeenCalled();
  expect(Stream.instances).toHaveLength(1);
});

it("flushes a burst only once per batch interval and keeps structured severity", async () => {
  renderPage();
  const first = await startLive();
  vi.useFakeTimers();
  act(() => {
    first.ready();
    first.line("ERROR:  structured INFO", "1", "info");
    first.line("plain warning", "2", "warning");
    vi.advanceTimersByTime(MEDIA_LOG_BATCH_MS - 1);
  });
  expect(screen.queryByText("plain warning")).toBeNull();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByText("plain warning").className).toContain("bg-amber");
  expect(screen.getByText("ERROR:  structured INFO", exactLogText).className).not.toContain("bg-destructive");
});

it("preserves a legacy celery deep link without relabeling it as media", async () => {
  renderPage("celery");
  await waitFor(() => expect(api.history).toHaveBeenCalledWith("celery", 200));
  expect(screen.getByRole("combobox", { name: "日志种类" }).textContent).toContain("旧队列");
  const legacy = await startLive();
  expect(legacy.kind).toBe("celery");
  act(() => { legacy.ready(); legacy.line("INFO: legacy"); });
  await screen.findByText("INFO: legacy");
  await select("日志种类", "媒体队列");
  const media = Stream.instances.at(-1)!;
  expect(media.kind).toBe("celery-media");
  act(() => {
    media.ready();
    media.emit({type:"line",kind:"celery",line:"legacy ghost"});
    media.emit({type:"warning",kind:"celery-media",source:"local",code:"window_gap"});
    media.line("INFO: media");
  });
  await screen.findByText("INFO: media");
  expect(screen.queryByText("legacy ghost")).toBeNull();
  expect(screen.getByText("本机日志窗口有缺口，期间可能遗漏日志")).toBeTruthy();
});

it("keeps remote stale lines during retry, then replaces the successful new window rather than duplicating it", async () => {
  renderPage();
  const first = await startLive();
  act(() => { first.ready("remote"); first.line("INFO: old remote"); first.emit({type:"error",code:"remote_unavailable",retryable:true}); });
  await screen.findByText("INFO: old remote");
  expect(screen.getByText("远端日志连接中断，请检查服务连接")).toBeTruthy();
  // Manual reconnect cancels the scheduled retry; until ready the old lines remain.
  fireEvent.click(screen.getByRole("button", { name: "重新连接" }));
  const next = Stream.instances.at(-1)!;
  expect(next.cursor).toBeUndefined();
  expect(screen.getByText("INFO: old remote")).toBeTruthy();
  act(() => { next.ready("remote"); next.line("INFO: new remote"); });
  expect(screen.queryByText("INFO: old remote")).toBeNull();
  await screen.findByText("INFO: new remote");
  expect(screen.getByText("已重新读取日志窗口，重连期间可能遗漏日志")).toBeTruthy();
});

it("automatically retries temporary network failures but does not retry a terminal unauthorized console", async () => {
  renderPage();
  const first = await startLive();
  vi.useFakeTimers();
  await act(async () => { first.ready(); first.onerror?.(); });
  act(() => vi.advanceTimersByTime(3000));
  const next = Stream.instances.at(-1)!;
  expect(next).not.toBe(first);
  api.probe.mockResolvedValueOnce(true);
  await act(async () => { next.onerror?.(); });
  expect(screen.getByText("控制台会话失效，请重新登录")).toBeTruthy();
  act(() => vi.advanceTimersByTime(6000));
  expect(Stream.instances).toHaveLength(2);
});
