// @vitest-environment jsdom
import { useEffect } from "react";
import type { BotBranchSnapshot } from "@/components/BotGitUpdatePanel";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getActiveJob, setActiveJob } from "@/utils/activeJobSession";
import UpdatePage from "@/pages/UpdatePage";

vi.mock("@/api/uiPreferences", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/uiPreferences")>()),
  fetchMiSansStatus: vi.fn(async () => ({ status: "ready" })),
}));
import ChangelogTimeline from "@/components/ChangelogTimeline";

it("groups date headings from plugin history and keeps linked version headings navigable", () => {
  const { container } = render(<ChangelogTimeline markdown={`## [v2.1.0](https://github.com/example/plugin/releases) - 2026-12-20
版本公告

## 2026-12-19
- 修正消息

## 2026-12-18
- 更新设置`} />);
  const releases = container.querySelectorAll("details");
  expect(releases).toHaveLength(3);
  expect(releases[0].querySelector("summary a")?.getAttribute("href")).toBe("https://github.com/example/plugin/releases");
  expect(releases[1].textContent).toContain("修正消息");
  expect(releases[2].textContent).toContain("更新设置");
});

it("groups releases without swallowing the intro, history link or code samples", () => {
  const { container } = render(<ChangelogTimeline markdown={`版本说明

## [1.2.0] - 2026-12-18
### Fixed
- 修正记录

    \`\`\`
    ## [0.1.0]
    \`\`\`

## [1.1.0] - 2026-12-01
旧版内容

…（仅展示最近 2 个版本，完整历史见 [CHANGELOG.md](https://github.com/PallasBot/Pallas-Bot)）`} />);
  const releases = container.querySelectorAll("details");
  expect(releases).toHaveLength(2);
  expect(releases[0].open).toBe(true);
  expect(releases[0].textContent).toContain("修正记录");
  expect(releases[1].open).toBe(false);
  expect(releases[1].textContent).toContain("旧版内容");
  expect(container.querySelector("a")?.closest("details")).toBeNull();
  expect(container.textContent).toContain("版本说明");
});

const api = vi.hoisted(() => ({
  active: vi.fn(),
  history: vi.fn(),
  check: vi.fn(),
  web: vi.fn(),
  bot: vi.fn(),
  open: vi.fn(),
  toast: vi.fn(),
  branchSnapshot: null as BotBranchSnapshot | null,
}));

vi.mock("@/api/fullConsole", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/fullConsole")>()),
  fetchUpdateApplyJobActive: api.active,
  fetchUpdateHistory: api.history,
  openUpdateApplyJobEventSource: api.open,
  fetchUpdateCheckAll: api.check,
  fetchUpdateCheck: api.web,
  fetchBotUpdateCheck: api.bot,
  fetchWebuiAutoUpdateStatus: vi.fn(async () => ({})),
  fetchInstances: vi.fn(async () => ({ nonebot_bots: [], db_bot_configs: [], bot_profiles: {} })),
}));

vi.mock("@/api/console", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/console")>()),
  fetchAiInstallStatus: vi.fn(async () => ({})),
  fetchPluginConfig: vi.fn(async () => ({ fields: [] })),
}));

vi.mock("@/hooks/useConsoleConfirm", () => ({
  useConsoleConfirm: () => ({ confirm: vi.fn(), confirmDialog: null }),
}));
vi.mock("@/hooks/useBotFavorites", () => ({ useBotFavorites: () => ({ favorites: new Set<number>() }) }));
vi.mock("@/components/BotGitUpdatePanel", () => ({
  default: ({ onBranchSnapshot }: { onBranchSnapshot?: (data: BotBranchSnapshot | null) => void }) => {
    useEffect(() => onBranchSnapshot?.(api.branchSnapshot), [onBranchSnapshot]);
    return null;
  },
}));
vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: api.toast }));

class StubEventSource {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  close = vi.fn();
  emit(data: unknown) {
    this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent);
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  api.active.mockResolvedValue(null);
  api.history.mockResolvedValue([]);
  api.branchSnapshot = null;
  api.check.mockResolvedValue({ webui: {}, bot: {}, plugins: [] });
});

afterEach(cleanup);

function renderUpdatePage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/update"]}><UpdatePage /></MemoryRouter>
    </QueryClientProvider>,
  );
}

it.each([
  { restart: true, saved: null, expected: true },
  { restart: false, saved: "job", expected: false },
  { restart: undefined, saved: "job", expected: true },
  { restart: undefined, saved: "older-job", expected: undefined },
])("uses active restart=$restart with session $saved", async ({ restart, saved, expected }) => {
  const stream = new StubEventSource();
  api.open.mockReturnValue(stream);
  api.active.mockResolvedValue({ job_id: "job", kind: "bot", phase: "running", restart });
  if (saved) setActiveJob("update-apply", saved, { kind: "bot", restart: "true" });
  renderUpdatePage();

  await screen.findByRole("dialog", { name: expected ? "正在更新并重启 Bot" : "正在更新 Bot" });
  expect(getActiveJob("update-apply")?.meta?.restart).toBe(expected === undefined ? undefined : String(expected));
  stream.emit({ type: "complete", phase: "done", result: { restart_scheduled: false } });
  await screen.findByRole("dialog", { name: expected ? "Bot 更新状态待确认" : "Bot 文件已更新" });
  expect(api.toast).not.toHaveBeenCalled();
});

it("retains result facts when resuming a partially applied batch update", async () => {
  const stream = new StubEventSource();
  api.open.mockReturnValue(stream);
  api.active.mockResolvedValue({ job_id: "batch", kind: "auto", phase: "running", restart: false });
  renderUpdatePage();
  await waitFor(() => expect(api.open).toHaveBeenCalledWith("batch"));
  stream.emit({
    type: "complete", phase: "failed", error: "部分更新失败",
    result: { tick: { result: "partial", targets: {
      bot: { result: "applied", from_tag: "v4.8.1", tag: "v4.8.2", recovery_ref: "refs/pallas/updates/resumed" },
      plugins: { result: "failed", error: "同步失败" },
    } } },
  });
  expect(await screen.findByText("v4.8.1 → v4.8.2")).toBeTruthy();
  expect(screen.getByText("refs/pallas/updates/resumed")).toBeTruthy();
  expect(api.toast).not.toHaveBeenCalled();
});

it("shows per-target version transitions and the Bot recovery ref once in batch history", async () => {
  const ref = "refs/pallas/updates/0123456789abcdef0123456789abcdef";
  api.history.mockResolvedValue([
    {
      job_id: "batch", kind: "auto", phase: "done", previous_version: "runtime-version",
      target: "v4.8.2", activation: "online", result: {
        tag: "v4.8.2", recovery_ref: ref, tick: { targets: {
          bot: { result: "applied", tag: "v4.8.2", from_tag: "v4.8.1", recovery_ref: ref },
          webui: { result: "applied", tag: "v1.4.0", from_tag: "v1.3.0" },
        } },
      },
    },
    {
      job_id: "single", kind: "bot", phase: "done", previous_version: "old-runtime",
      target: "v4.7.1", result: { from_tag: "v4.7.0", recovery_ref: "refs/pallas/updates/single" },
    },
    {
      job_id: "web-only", kind: "auto", phase: "done", previous_version: "bot-runtime",
      result: { tick: { targets: { webui: { tag: "v1.3.0", from_tag: "v1.2.0" } } } },
    },
  ]);
  renderUpdatePage();
  const details = screen.getByText("更新历史").closest("details")!;
  details.open = true;
  fireEvent(details, new Event("toggle"));

  const history = within(screen.getByRole("list", { name: "最近更新记录" }));
  expect(await history.findByText("v4.8.1 → v4.8.2")).toBeTruthy();
  expect(history.getByText("v1.3.0 → v1.4.0")).toBeTruthy();
  expect(history.getByText("v1.2.0 → v1.3.0")).toBeTruthy();
  expect(history.getByText("v4.7.0 → v4.7.1")).toBeTruthy();
  expect(history.getAllByText(ref)).toHaveLength(1);
  expect(history.getByText("refs/pallas/updates/single")).toBeTruthy();
  expect(history.queryByText(/runtime/)).toBeNull();
});

const conflict = {
  error_code: "git_stash_conflict",
  recovery_ref: "refs/pallas/updates/0123456789abcdef0123456789abcdef",
  stash_sha: "a".repeat(40),
  conflict_files: [`src/${"longFileName".repeat(12)}.py`],
  restart_scheduled: false,
  activation: "not_scheduled",
};

it("shows a single Bot conflict in the progress dialog and blocks the restart steps", async () => {
  const stream = new StubEventSource();
  api.open.mockReturnValue(stream);
  api.active.mockResolvedValue({ job_id: "bot-conflict", kind: "bot", phase: "running", restart: true });
  renderUpdatePage();
  await screen.findByRole("dialog", { name: "正在更新并重启 Bot" });

  stream.emit({ type: "complete", phase: "failed", error: "后端冲突文本", result: conflict });
  const dialog = within(await screen.findByRole("dialog", { name: "恢复暂存时发现冲突" }));
  expect(dialog.getByText("先处理冲突，再重启 Bot")).toBeTruthy();
  expect(dialog.getByText(conflict.recovery_ref)).toBeTruthy();
  expect(dialog.getByText(conflict.stash_sha)).toBeTruthy();
  expect(dialog.getByText(conflict.conflict_files[0])).toBeTruthy();
  expect(dialog.queryByText("等待 Bot 重新连接")).toBeNull();
  expect(api.toast).not.toHaveBeenCalled();
});

it.each(["tick", "targets"])("shows a batch Bot conflict from %s in recovery and history", async (level) => {
  const stream = new StubEventSource();
  api.open.mockReturnValue(stream);
  api.active.mockResolvedValue({ job_id: "batch-conflict", kind: "auto", phase: "running", restart: false });
  const targets = { bot: { ...conflict, result: "failed" }, webui: { result: "applied", from_tag: "v1.3.0", tag: "v1.4.0" } };
  const result = { activation: "not_scheduled", restart_scheduled: false, recovery_ref: conflict.recovery_ref,
    ...(level === "tick" ? { tick: { result: "partial", targets } } : { targets }) };
  api.history.mockResolvedValue([{ job_id: "batch-conflict", kind: "auto", phase: "failed", error: "部分更新失败", result }]);
  renderUpdatePage();
  await waitFor(() => expect(api.open).toHaveBeenCalledWith("batch-conflict"));
  stream.emit({ type: "complete", phase: "failed", error: "部分更新失败", result });

  const alert = within(await screen.findByRole("alert"));
  expect(alert.getByText("恢复暂存时发现冲突")).toBeTruthy();
  expect(alert.getByText("先处理冲突，再重启 Bot")).toBeTruthy();
  expect(alert.getByText(conflict.conflict_files[0])).toBeTruthy();
  const details = screen.getByText("更新历史").closest("details")!;
  details.open = true;
  fireEvent(details, new Event("toggle"));
  const history = within(screen.getByRole("list", { name: "最近更新记录" }));
  expect(await history.findByText(/恢复暂存时发现冲突/)).toBeTruthy();
  expect(history.getByText("v1.3.0 → v1.4.0")).toBeTruthy();
  expect(history.getAllByText(conflict.recovery_ref)).toHaveLength(1);
});

it.each([
  ["git_stash_push_failed", "暂存本地改动失败"],
  ["git_stash_restore_failed", "恢复暂存失败"],
  [undefined, "旧 Bot 更新失败文本"],
])("labels history with error code %s or the legacy error text", async (errorCode, expected) => {
  api.history.mockResolvedValue([{
    job_id: "previous-error", kind: "bot", phase: "failed", error: "旧 Bot 更新失败文本",
    result: errorCode ? { error_code: errorCode } : null,
  }]);
  renderUpdatePage();
  const details = screen.getByText("更新历史").closest("details")!;
  details.open = true;
  fireEvent(details, new Event("toggle"));
  const history = within(screen.getByRole("list", { name: "最近更新记录" }));
  expect(await history.findByText(new RegExp(expected))).toBeTruthy();
});

it("retains the old plain-text Bot failure in the progress dialog", async () => {
  const stream = new StubEventSource();
  api.open.mockReturnValue(stream);
  api.active.mockResolvedValue({ job_id: "legacy-error", kind: "bot", phase: "running" });
  renderUpdatePage();
  await screen.findByRole("dialog", { name: "正在更新 Bot" });
  stream.emit({ type: "complete", phase: "failed", error: "旧 Bot 更新失败文本" });
  const dialog = within(await screen.findByRole("dialog", { name: "Bot 更新未完成" }));
  expect(dialog.getByText("旧 Bot 更新失败文本")).toBeTruthy();
});

it("closes the resumed update watcher on unmount without clearing the job or handling late completion", async () => {
  const stream = new StubEventSource();
  api.open.mockReturnValue(stream);
  setActiveJob("update-apply", "job-update", { kind: "web" });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/update"]}>
        <UpdatePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  await waitFor(() => expect(api.open).toHaveBeenCalledWith("job-update"));
  view.unmount();
  expect(stream.close).toHaveBeenCalledTimes(1);
  expect(getActiveJob("update-apply")?.jobId).toBe("job-update");

  stream.emit({ type: "complete", result: { message: "late completion" } });
  expect(api.toast).not.toHaveBeenCalled();
  expect(getActiveJob("update-apply")?.jobId).toBe("job-update");
});

it("cancels the completed web update's delayed reload when leaving the page", async () => {
  const stream = new StubEventSource();
  api.open.mockReturnValue(stream);
  setActiveJob("update-apply", "job-completed", { kind: "web" });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/update"]}><UpdatePage /></MemoryRouter>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(api.open).toHaveBeenCalledWith("job-completed"));
  const setTimeoutSpy = vi.spyOn(window, "setTimeout");
  const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
  try {
    stream.emit({ type: "complete", result: { message: "web update complete" } });
    await waitFor(() => expect(setTimeoutSpy.mock.calls.some((call) => call[1] === 800)).toBe(true));
    const index = setTimeoutSpy.mock.calls.findIndex((call) => call[1] === 800);
    const timer = setTimeoutSpy.mock.results[index].value;
    const lateReload = setTimeoutSpy.mock.calls[index][0] as () => void;
    view.unmount();
    expect(clearTimeoutSpy).toHaveBeenCalledWith(timer);
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      lateReload();
      expect(consoleErrorSpy).not.toHaveBeenCalled();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  } finally {
    // Keep the intentionally failing regression from actually reloading jsdom.
    for (let index = 0; index < setTimeoutSpy.mock.calls.length; index += 1) {
      if (setTimeoutSpy.mock.calls[index][1] === 800) window.clearTimeout(setTimeoutSpy.mock.results[index].value);
    }
    setTimeoutSpy.mockRestore();
    clearTimeoutSpy.mockRestore();
  }
});

it("identifies an installed WebUI dev build without calling it the latest stable version", async () => {
  const sha = "0123456789abcdef0123456789abcdef01234567";
  api.check.mockResolvedValue({
    webui: { current_tag: `dev-${sha}`, latest_tag: "v1.0.2", has_update: false },
    bot: {},
    plugins: [],
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { container } = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/update"]}><UpdatePage /></MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText("dev-0123456");
  const webui = within(container.querySelector<HTMLElement>("#console-update-webui")!);
  expect(webui.getByText("开发版本")).toBeTruthy();
  expect(webui.getByText("最新正式版")).toBeTruthy();
  expect(webui.queryByText("已是最新")).toBeNull();
});

it("shows the finished WebUI check while Bot is pending and keeps it on Bot failure", async () => {
  api.check.mockResolvedValue({
    refresh_pending: true,
    webui: { current_tag: "v1.0.1", refresh_pending: true },
    bot: { current_tag: "v4.7.0", refresh_pending: true },
  });
  api.web.mockResolvedValue({ current_tag: "v1.0.1", latest_tag: "v1.0.2", has_update: true });
  let fail!: () => void;
  api.bot.mockResolvedValue({ current_tag: "v4.7.0", latest_tag: "v4.7.1", has_update: true })
    .mockImplementationOnce(() => new Promise((_, reject) => { fail = () => reject(new Error("offline")); }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/update"]}><UpdatePage /></MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText("v1.0.2");
  expect(screen.getByText("v4.7.0")).toBeTruthy();
  expect((screen.getByRole("button", { name: "应用 WebUI 更新" }) as HTMLButtonElement).disabled).toBe(false);
  await act(async () => fail());
  await screen.findByText(/检查失败：/);
  expect(screen.getByText("v1.0.2")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "检查更新" }));
  await waitFor(() => expect(api.web).toHaveBeenLastCalledWith(true));
  expect(api.bot).toHaveBeenLastCalledWith(true);
  await screen.findByText("v4.7.1");
});

it("shows a prior check immediately, then checks fresh on demand and preserves a failed side's result", async () => {
  const stamp = Date.UTC(2026, 11, 21, 7, 0) / 1000;
  const old = { webui: { current_tag: "v1.0.1", latest_tag: "v1.0.2", has_update: true, checked_at: stamp }, bot: {} };
  let finish!: (result: unknown) => void;
  api.check.mockResolvedValueOnce({ ...old, checked_at: stamp, refresh_pending: true })
    .mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
    .mockResolvedValueOnce({
      ...old,
      checked_at: stamp,
      webui: { ...old.webui, error: "网络不可用", using_cached_result: true },
    });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/update"]}>
        <UpdatePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  await screen.findByText("v1.0.2");
  expect(screen.getByText(/上次成功检查/)).toBeTruthy();
  expect(api.check.mock.calls).toEqual([["cached"], []]);

  await act(async () => finish({ ...old, checked_at: stamp }));
  const check = await screen.findByRole("button", { name: "检查更新" });
  fireEvent.click(check);
  expect((await screen.findByText(/刷新失败，显示上次成功检查/)).textContent).toContain("网络不可用");
  expect(screen.getByText("v1.0.2")).toBeTruthy();
  expect(screen.getByText("上次结果")).toBeTruthy();
  expect((screen.getByRole("button", { name: "应用 WebUI 更新" }) as HTMLButtonElement).disabled).toBe(true);
  expect(api.check).toHaveBeenLastCalledWith("fresh");
});

it("puts the Docker host guide above the opt-in overlay and links it from automatic updates", async () => {
  api.check.mockResolvedValue({
    webui: {},
    bot: {
      deployment_mode: "docker", current_tag: "v4.7.0", runtime_version: "v4.7.0",
      image_version: "v4.6.0", latest_tag: "v4.8.0", has_update: true,
    },
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(["health"], { pallas_bot: "4.6.1" });
  const { container } = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/update"]}><UpdatePage /></MemoryRouter>
    </QueryClientProvider>,
  );
  const guide = await screen.findByRole("region", { name: "宿主机镜像更新" });
  const bot = within(container.querySelector<HTMLElement>("#console-update-bot")!);
  const overlay = bot.getByText("容器内覆盖更新").closest("details")!;
  expect(overlay.open).toBe(false);
  expect(guide.compareDocumentPosition(overlay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(bot.getByText("4.6.1")).toBeTruthy();
  expect(bot.getByText("容器内已安装 v4.7.0")).toBeTruthy();
  expect(bot.getByText("v4.6.0")).toBeTruthy();

  fireEvent.mouseDown(screen.getByRole("tab", { name: "自动更新" }), { button: 0, ctrlKey: false });
  expect(await screen.findByText("宿主机镜像定时更新")).toBeTruthy();
  expect(screen.getByText("Bot 本体（容器内覆盖）")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "查看宿主机命令" }));
  expect(await screen.findByRole("region", { name: "宿主机镜像更新" })).toBe(document.activeElement);
});

it("distinguishes boot version, local checkout and remote tip and makes a long version readable", async () => {
  api.check.mockResolvedValue({
    webui: {},
    bot: { deployment_mode: "dev_clone", update_track: "branch", current_tag: "", current_commit: "", latest_commit: "abcdef0890123456", has_update: true },
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(["health"], { pallas_bot: "v4.7.0-5-g1122334" });
  queryClient.setQueryData(["bot-git-status"], { head: { short_sha: "7654321" } });
  const { container } = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/update"]}><UpdatePage /></MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText("本地当前提交");
  const stats = within(container.querySelector<HTMLElement>("#console-update-bot .update-page__release-summary")!);
  expect(stats.getAllByRole("definition").map((cell) => cell.textContent)).toEqual([
    "v4.7.0-5-g1122334", "7654321", "abcdef0",
  ]);
  fireEvent.click(stats.getByRole("button", { name: "查看完整Bot 启动版本" }));
  const details = await screen.findByRole("dialog", { name: "Bot 启动版本" });
  expect(within(details).getByText("v4.7.0-5-g1122334")).toBeTruthy();
});

it("uses the latest row of the same branch instead of a cached older remote tip", async () => {
  api.branchSnapshot = { branch: "dev", local: "12ef10d", tip: "12ef10d", atTip: true };
  api.check.mockResolvedValue({
    webui: {},
    bot: {
      deployment_mode: "dev_clone", update_track: "branch", update_branch: "dev",
      current_commit: "eb871c4", latest_commit: "eb871c4", has_update: false,
    },
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["health"], { pallas_bot: "v4.7.0-2-g12ef10d" });
  const { container } = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/update"]}><UpdatePage /></MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText("分支已同步");
  const stats = within(container.querySelector<HTMLElement>("#console-update-bot .update-page__release-summary")!);
  expect(stats.getAllByRole("definition").map((cell) => cell.textContent)).toEqual([
    "v4.7.0-2-g12ef10d", "12ef10d", "12ef10d",
  ]);
  expect(stats.queryByText("eb871c4")).toBeNull();
});
