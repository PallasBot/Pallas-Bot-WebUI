// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AiConfigChromeProvider, useAiConfigChromeSlots } from "@/components/ai/AiConfigChromeContext";
import { DraftProtectionProvider } from "@/components/DraftProtection";
import { getActiveJob } from "@/utils/activeJobSession";
import AiConfigConnectionSection from "@/pages/ai/sections/AiConfigConnectionSection";
import AiConfigMediaSection from "@/pages/ai/sections/AiConfigMediaSection";

const api = vi.hoisted(() => ({
  config: vi.fn(),
  installStatus: vi.fn(),
  runtime: vi.fn(),
  installActive: vi.fn(),
  plan: vi.fn(),
  mediaDownloadActive: vi.fn(),
  install: vi.fn(),
  open: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("@/api/console", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/console")>()),
  fetchAiExtensionConfig: api.config,
  fetchAiInstallStatus: api.installStatus,
  fetchAiRuntimeStatus: api.runtime,
  fetchMediaAssetsDownloadActive: api.mediaDownloadActive,
  postAiInstall: api.install,
  previewAiInstall: api.plan,
  openAiInstallJobEventSource: api.open,
}));

vi.mock("@/api/consoleApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/consoleApi")>()),
  fetchAiInstallJobActive: api.installActive,
}));

vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: api.toast }));
vi.mock("@/api/mediaReadinessApi", () => ({
  fetchMediaReadiness: vi.fn(async () => ({ mode: "local", capability_preparation_supported: true, capabilities: [], preflight: [] })),
  alignMediaToken: vi.fn(),
}));

function ChromeSlot() {
  return <div>{useAiConfigChromeSlots().middle}</div>;
}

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
  api.config.mockResolvedValue({ base_url: "", api_prefix: "/api", timeout_sec: 30 });
  api.installStatus.mockResolvedValue({ can_clone: true, can_bootstrap: false, can_update: false });
  api.runtime.mockResolvedValue({ running: false, can_manage: true, health: { ok: true } });
  api.installActive.mockResolvedValue(null);
  api.plan.mockResolvedValue(undefined);
  api.mediaDownloadActive.mockResolvedValue(null);
  api.install.mockResolvedValue({ job_id: "ai-install-job" });
});

afterEach(cleanup);

it.each([
  ["connection", "/connection", <AiConfigConnectionSection />],
  ["media", "/media?panel=service", <AiConfigMediaSection />],
  ["sing", "/media?panel=sing", <AiConfigMediaSection />],
])("cancels the %s install watcher on unmount, not the job", async (_name, path, section) => {
  if (_name === "sing") api.runtime.mockResolvedValue({ running: false, can_manage: false, health: { ok: false } });
  const user = userEvent.setup();
  const stream = new StubEventSource();
  api.open.mockReturnValue(stream);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [{ path: "*", element: (
      <DraftProtectionProvider>
        <AiConfigChromeProvider search="" setSearch={() => undefined}>
          <ChromeSlot />
          {section}
        </AiConfigChromeProvider>
      </DraftProtectionProvider>
    ) }],
    { initialEntries: [path] },
  );
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  if (_name === "connection") await user.click(await screen.findByRole("tab", { name: "运行时" }));
  if (_name === "sing") {
    await user.click(await screen.findByRole("button", { name: "安装并启动媒体服务" }));
    expect(api.install).not.toHaveBeenCalled();
    await user.click(await screen.findByRole("button", { name: "确认安装" }));
  } else {
    if (_name === "media") {
      const chooser = await screen.findByRole("group", { name: "准备能力" });
      await user.click(within(chooser).getByRole("button", { name: "唱歌" }));
    }
    await user.click(await screen.findByRole("button", { name: "下载并安装" }));
    if (_name === "media") {
      expect(api.install).not.toHaveBeenCalled();
      await user.click(await screen.findByRole("button", { name: "确认安装" }));
    }
  }
  if (_name === "media" || _name === "sing") await waitFor(() => expect(api.install).toHaveBeenCalledWith(expect.objectContaining({ prepare_media_token: true, prepare_capabilities: ["sing"] })));
  await waitFor(() => expect(api.open).toHaveBeenCalledWith("ai-install-job"));
  expect(getActiveJob("ai-install")?.jobId).toBe("ai-install-job");

  view.unmount();

  expect(stream.close).toHaveBeenCalledTimes(1);
  expect(getActiveJob("ai-install")?.jobId).toBe("ai-install-job");
  stream.emit({ type: "complete", message: "late completion" });
  expect(api.toast).not.toHaveBeenCalled();
  expect(getActiveJob("ai-install")?.jobId).toBe("ai-install-job");
});

it("does not resubmit an expired server plan or substitute other capabilities", async () => {
  api.runtime.mockResolvedValue({ running: false, can_manage: false, health: { ok: false } });
  api.plan.mockResolvedValue({ plan_id: "old", expires_at: 100, steps: ["bootstrap"], blocked_reasons: [], starts_runtime: true, selected_capabilities: ["sing"], device: "cpu", download_bytes: null, disk_bytes: 0 });
  const user = userEvent.setup();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: "*", element: <DraftProtectionProvider><AiConfigChromeProvider search="" setSearch={() => undefined}><AiConfigMediaSection /></AiConfigChromeProvider></DraftProtectionProvider> }], { initialEntries: ["/media?panel=sing"] });
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router}/></QueryClientProvider>);
  await user.click(await screen.findByRole("button", { name: "安装并启动媒体服务" }));
  expect(await screen.findByText("预计下载：未知；磁盘峰值：0 B")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "确认安装" }));
  expect(await screen.findByText("安装计划已过期；请重新预检并确认")).toBeTruthy();
  expect(api.install).not.toHaveBeenCalled();
});

it("TTS preflight only requests TTS and a blocker prevents any install", async () => {
  api.runtime.mockResolvedValue({ running: false, can_manage: false, health: { ok: false } });
  api.plan.mockResolvedValue({ plan_id: "p", expires_at: Date.now()/1000+100, steps: [], blocked_reasons: ["磁盘不足"], starts_runtime: true, preflight: [{id:"disk",label:"磁盘",status:"failed",required:true,reason:"容量不足",action:"free_disk"}] });
  const user = userEvent.setup();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: "*", element: <DraftProtectionProvider><AiConfigChromeProvider search="" setSearch={() => undefined}><AiConfigMediaSection /></AiConfigChromeProvider></DraftProtectionProvider> }], { initialEntries: ["/media?panel=tts"] });
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router}/></QueryClientProvider>);
  await user.click(await screen.findByRole("button", { name: "安装并启动媒体服务" }));
  expect(await screen.findByText("磁盘：容量不足；在目标磁盘释放空间后重试")).toBeTruthy();
  expect(api.plan).toHaveBeenCalledWith(expect.objectContaining({prepare_capabilities:["tts"]}));
  expect(api.install).not.toHaveBeenCalled();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});
