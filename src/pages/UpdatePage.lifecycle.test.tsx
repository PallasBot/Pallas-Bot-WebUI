// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getActiveJob, setActiveJob } from "@/utils/activeJobSession";
import UpdatePage from "@/pages/UpdatePage";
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
  check: vi.fn(),
  open: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("@/api/fullConsole", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/fullConsole")>()),
  fetchUpdateApplyJobActive: api.active,
  openUpdateApplyJobEventSource: api.open,
  fetchUpdateCheckAll: api.check,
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
vi.mock("@/components/BotGitUpdatePanel", () => ({ default: () => null }));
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
  api.check.mockResolvedValue({ webui: {}, bot: {}, plugins: [] });
});

afterEach(cleanup);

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
  expect(api.check).toHaveBeenLastCalledWith("fresh");
});
