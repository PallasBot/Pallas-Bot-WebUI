// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, Route, Routes, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DraftProtectionProvider } from "@/components/DraftProtection";
import MediaPage from "@/pages/media/MediaPage";

const api = vi.hoisted(() => ({
  fetchAiExtensionConfig: vi.fn(),
  fetchAiInstallStatus: vi.fn(),
  fetchLatestAiInstallJob: vi.fn(),
  recheckAiInstallJob: vi.fn(),
  recoverAiInstallConfig: vi.fn(),
  openAiInstallJobEventSource: vi.fn(),
  fetchAiInstallJobSnapshot: vi.fn(),
  fetchAiRuntimeStatus: vi.fn(),
  fetchMediaAssetsDownloadActive: vi.fn(),
  fetchSingBackends: vi.fn(),
  fetchSingSpeakers: vi.fn(),
  fetchPluginConfig: vi.fn(),
  fetchPlugins: vi.fn(),
  fetchAiInstallJobActive: vi.fn(),
  fetchLlmProvidersConfig: vi.fn(),
}));

vi.mock("@/api/console", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/console")>()),
  fetchAiExtensionConfig: api.fetchAiExtensionConfig,
  fetchAiInstallStatus: api.fetchAiInstallStatus,
  fetchLatestAiInstallJob: api.fetchLatestAiInstallJob,
  recheckAiInstallJob: api.recheckAiInstallJob,
  recoverAiInstallConfig: api.recoverAiInstallConfig,
  openAiInstallJobEventSource: api.openAiInstallJobEventSource,
  fetchAiInstallJobSnapshot: api.fetchAiInstallJobSnapshot,
  fetchAiRuntimeStatus: api.fetchAiRuntimeStatus,
  fetchMediaAssetsDownloadActive: api.fetchMediaAssetsDownloadActive,
  fetchSingBackends: api.fetchSingBackends,
  fetchSingSpeakers: api.fetchSingSpeakers,
  fetchPluginConfig: api.fetchPluginConfig,
}));
vi.mock("@/api/consoleApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/consoleApi")>()),
  fetchAiInstallJobActive: api.fetchAiInstallJobActive,
  fetchLlmProvidersConfig: api.fetchLlmProvidersConfig,
}));
vi.mock("@/api/fullConsole", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/fullConsole")>()),
  fetchPlugins: api.fetchPlugins,
}));
vi.mock("@/components/config/DynamicConfigPanel", () => ({
  default: ({
    fields,
    fieldValues,
    onFieldChange,
  }: {
    fields: Array<{ name: string }>;
    fieldValues: Record<string, string>;
    onFieldChange: (name: string, value: string) => void;
  }) => (
    <>
      {fields.map((field) => (
        <label key={field.name}>
          {field.name}
          <input
            aria-label={field.name}
            value={fieldValues[field.name] ?? ""}
            onChange={(event) => onFieldChange(field.name, event.target.value)}
          />
        </label>
      ))}
    </>
  ),
}));

function renderMedia(initialEntry: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      {
        path: "*",
        element: (
          <DraftProtectionProvider>
            <Routes>
              <Route path="/media" element={<MediaPage />} />
            </Routes>
          </DraftProtectionProvider>
        ),
      },
    ],
    { initialEntries: [initialEntry] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  Object.defineProperties(HTMLElement.prototype, {
    hasPointerCapture: { configurable: true, value: () => false },
    setPointerCapture: { configurable: true, value: () => undefined },
    releasePointerCapture: { configurable: true, value: () => undefined },
    scrollIntoView: { configurable: true, value: () => undefined },
  });
  api.fetchAiExtensionConfig.mockResolvedValue({ base_url: "", timeout_sec: 30, token: "" });
  api.fetchAiInstallStatus.mockResolvedValue({});
  api.fetchLatestAiInstallJob.mockResolvedValue(null);
  api.recheckAiInstallJob.mockResolvedValue({});
  api.recoverAiInstallConfig.mockResolvedValue({});
  api.fetchAiRuntimeStatus.mockResolvedValue({ running: true, health: { ok: true } });
  api.fetchMediaAssetsDownloadActive.mockResolvedValue(null);
  api.fetchSingBackends.mockResolvedValue({ backends: [] });
  api.fetchSingSpeakers.mockResolvedValue({
    default_speaker: "speaker-a",
    preferred_backend: "",
    song_cache_days: 7,
    song_cache_size: 10,
    speaker_backends: {},
    speakers: [{ id: "speaker-a", ready: true }],
  });
  api.fetchPluginConfig.mockResolvedValue({
    plugin: "sing",
    fields: [{ name: "sing_speakers", kind: "string", current: "{}" }],
  });
  api.fetchLlmProvidersConfig.mockResolvedValue({ providers: [] });
  api.fetchPlugins.mockResolvedValue([{ name: "sing", resolved_plugin_id: "sing" }]);
  api.fetchAiInstallJobActive.mockResolvedValue(null);
});

vi.mock("@/api/mediaReadinessApi", () => ({ fetchMediaReadiness: vi.fn(async () => ({ mode: "local", capabilities: [], preflight: [] })), alignMediaToken: vi.fn(), probeMediaReadiness: vi.fn() }));

afterEach(cleanup);

it("confirms switching away from a dirty sing audio mapping and preserves it on cancel", async () => {
  const user = userEvent.setup();
  const router = renderMedia("/media?panel=sing");
  const field = await screen.findByLabelText("sing_speakers") as HTMLInputElement;
  fireEvent.change(field, { target: { value: '{"speaker-a":"draft.wav"}' } });
  await router.navigate("/media?panel=sing&filter=keep#mapping");
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(field.value).toBe('{"speaker-a":"draft.wav"}');

  const sections = within(await screen.findByRole("navigation", { name: "媒体配置分区" }));
  expect(sections.getAllByRole("link").map(link => link.textContent?.trim())).toEqual([
    "媒体服务", "媒体资产", "唱歌", "牛牛说", "画画", "绘图归档", "点歌",
  ]);
  await user.click(sections.getByRole("link", { name: "绘图归档" }));

  expect(await screen.findByRole("alertdialog")).not.toBeNull();
  expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: "取消" }));
  await waitFor(() => expect(router.state.location.search).toBe("?panel=sing&filter=keep"));
  expect(router.state.location.hash).toBe("#mapping");
  expect(field.value).toBe('{"speaker-a":"draft.wav"}');

  await router.navigate("/media?panel=draw-raw&filter=keep#mapping");
  expect(await screen.findByRole("alertdialog")).not.toBeNull();
  await user.click(await screen.findByRole("button", { name: "不保存并离开" }));
  await waitFor(() => expect(router.state.location.search).toBe("?panel=draw&filter=keep"));
  expect(screen.queryByLabelText("sing_speakers")).toBeNull();
});

it("keeps the completed installation inside the runtime card and hides its historical progress", async () => {
  api.fetchAiInstallStatus.mockResolvedValue({ can_bootstrap: true });
  api.fetchLatestAiInstallJob.mockResolvedValue({ job_id: "done", phase: "done", progress_percent: 100, updated_at: 100, log_lines: ["安装日志"] });
  const user = userEvent.setup();
  renderMedia("/media?panel=service");
  const task = await screen.findByRole("region", { name: "安装任务" });
  expect(task.closest("#media-install-runtime")).not.toBeNull();
  expect(within(task).getByText("待核验")).not.toBeNull();
  expect(within(task).queryByRole("progressbar")).toBeNull();
  expect(within(task).getByRole("button", { name: "复检能力" }).getAttribute("data-control-size")).toBe("sm");
  expect(within(task).queryByRole("button", { name: "重新读取进度" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "收起安装与运行" }));
  expect(within(task).getByRole("button", { name: "安装详情" })).not.toBeNull();
  await user.click(within(task).getByRole("button", { name: "安装详情" }));
  const refresh = within(task).getByRole("button", { name: "重新读取进度" });
  expect(within(task).getByText(/最后更新/)).not.toBeNull();
  expect(within(task).getByText("安装日志")).not.toBeNull();
  await user.click(refresh);
  await waitFor(() => expect(api.fetchLatestAiInstallJob).toHaveBeenCalledTimes(2));
});

it("opens installation recovery diagnostics and preserves recheck and rollback actions", async () => {
  api.fetchLatestAiInstallJob.mockResolvedValue({
    job_id: "interrupted", phase: "failed", progress_percent: 50,
    recovery_state: "requires_recheck", recovery_blocked: "config_pending",
    allowed_actions: ["recheck", "recover_config"], error: "安装未完成",
  });
  const user = userEvent.setup();
  renderMedia("/media?panel=service");
  const task = await screen.findByRole("region", { name: "安装任务" });
  expect(task.closest("#media-install-runtime")).not.toBeNull();
  expect(within(task).getByText("待复检")).not.toBeNull();
  expect(within(task).getByText("安装中断，待复检")).not.toBeNull();
  expect(within(task).getByRole("button", { name: "收起详情" })).not.toBeNull();
  const rollback = within(task).getByRole("button", { name: "回退本次配置" });
  expect(rollback).not.toBeNull();
  await user.click(within(task).getByRole("button", { name: "复检安装结果" }));
  await waitFor(() => expect(api.recheckAiInstallJob).toHaveBeenCalledWith("interrupted"));
  await user.click(rollback);
  expect(await screen.findByRole("alertdialog")).not.toBeNull();
  await user.click(screen.getByRole("button", { name: "确认回退" }));
  await waitFor(() => expect(api.recoverAiInstallConfig).toHaveBeenCalledWith("interrupted"));
});

it("shows verified jobs without a progress bar or a permanent recheck button", async () => {
  api.fetchLatestAiInstallJob.mockResolvedValue({
    job_id: "verified", phase: "done", progress_percent: 100, recheck_code: "verified",
  });
  renderMedia("/media?panel=service");
  const task = await screen.findByRole("region", { name: "安装任务" });
  expect(within(task).getByText("已核验")).not.toBeNull();
  expect(within(task).queryByRole("progressbar")).toBeNull();
  expect(within(task).queryByRole("button", { name: "复检能力" })).toBeNull();
  await waitFor(() => expect(within(task).getByRole("button", { name: "安装详情" })).not.toBeNull());
});

it("keeps installation tasks and recovery on the media service page only", async () => {
  api.fetchLatestAiInstallJob.mockResolvedValue({
    job_id: "unknown", phase: "failed", recovery_state: "requires_recheck", recovery_blocked: "process_active", allowed_actions: ["recheck"],
  });
  const router = renderMedia("/media?panel=sing");
  await waitFor(() => expect(api.fetchLatestAiInstallJob).toHaveBeenCalled());
  await screen.findByLabelText("sing_speakers");
  expect(screen.queryByRole("region", { name: "安装任务" })).toBeNull();
  for (const panel of ["assets", "tts", "ncm", "draw"]) {
    await router.navigate(`/media?panel=${panel}`);
    expect(screen.queryByRole("region", { name: "安装任务" })).toBeNull();
  }
  await router.navigate("/media?panel=service");
  const task = await screen.findByRole("region", { name: "安装任务" });
  expect(within(task).getByText("旧安装进程仍在运行；暂不可重新安装")).not.toBeNull();
  expect((within(task).getByRole("button", { name: "复检安装结果" }) as HTMLButtonElement).disabled).toBe(true);
});

it("shows active progress but collapses historical progress when the job completes", async () => {
  const stream = { onopen: () => {}, onmessage: (_event: MessageEvent) => {}, onerror: () => {}, close: vi.fn() };
  api.openAiInstallJobEventSource.mockReturnValue(stream);
  api.fetchLatestAiInstallJob.mockResolvedValue({ job_id: "active", phase: "running", progress_percent: 40, step: "bootstrap" });
  api.fetchAiInstallJobSnapshot.mockResolvedValue({ job_id: "active", phase: "done", progress_percent: 100 });
  renderMedia("/media?panel=service");
  await waitFor(() => expect(api.openAiInstallJobEventSource).toHaveBeenCalled());
  act(() => stream.onopen());
  const task = await screen.findByRole("region", { name: "安装任务" });
  expect(within(task).getByRole("progressbar").getAttribute("aria-valuenow")).toBe("40");
  act(() => stream.onmessage({ data: JSON.stringify({ type: "complete" }) } as MessageEvent));
  await waitFor(() => expect(within(task).getByText("待核验")).not.toBeNull());
  expect(within(task).queryByRole("progressbar")).toBeNull();
  await waitFor(() => expect(within(task).getByRole("button", { name: "安装详情" })).not.toBeNull());
});
