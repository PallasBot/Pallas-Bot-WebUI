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
import MediaDirectory from "@/pages/media/MediaDirectory";

const api = vi.hoisted(() => ({
  browse: vi.fn(),
  register: vi.fn(),
  manage: vi.fn(),
  config: vi.fn(),
  installStatus: vi.fn(),
  runtime: vi.fn(),
  callback: vi.fn(),
  saveConfig: vi.fn(),
  testConnection: vi.fn(),
  installActive: vi.fn(),
  installSnapshot: vi.fn(),
  installLatest: vi.fn(),
  plan: vi.fn(),
  recheck: vi.fn(),
  recoverConfig: vi.fn(),
  probe: vi.fn(),
  mediaDownloadActive: vi.fn(),
  install: vi.fn(),
  open: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("@/api/console", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/console")>()),
  browseAiDirectory: api.browse,
  registerAiDirectory: api.register,
  setAiManagement: api.manage,
  fetchAiExtensionConfig: api.config,
  fetchAiInstallStatus: api.installStatus,
  fetchAiRuntimeStatus: api.runtime,
  putAiRuntimeCallback: api.callback,
  putAiExtensionConfig: api.saveConfig,
  postAiExtensionTest: api.testConnection,
  fetchMediaAssetsDownloadActive: api.mediaDownloadActive,
  postAiInstall: api.install,
  previewAiInstall: api.plan,
  fetchAiInstallJobSnapshot: api.installSnapshot,
  fetchLatestAiInstallJob: api.installLatest,
  recheckAiInstallJob: api.recheck,
  recoverAiInstallConfig: api.recoverConfig,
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
  probeMediaReadiness: api.probe,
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
  api.callback.mockResolvedValue({ ok: true });
  api.saveConfig.mockResolvedValue({});
  api.testConnection.mockResolvedValue({ ok: true });
  api.installActive.mockResolvedValue(null);
  api.installLatest.mockResolvedValue(null);
  api.installSnapshot.mockResolvedValue({ job_id: "ai-install-job", phase: "running", progress_percent: 12, updated_at: 1700000000 });
  api.plan.mockResolvedValue(undefined);
  api.recheck.mockResolvedValue(undefined);
  api.recoverConfig.mockResolvedValue(undefined);
  api.probe.mockResolvedValue({mode:"local",capabilities:[],preflight:[]});
  api.mediaDownloadActive.mockResolvedValue(null);
  api.install.mockResolvedValue({ job_id: "ai-install-job" });
});

afterEach(cleanup);

it("browses server folders and waits for confirmation before switching", async () => {
  const user = userEvent.setup();
  api.browse.mockResolvedValue({ current: "/srv", entries: [] });
  api.register.mockResolvedValue({ path: "/srv/new", installed: false });
  const refresh = vi.fn().mockResolvedValue(undefined);
  render(<MediaDirectory status={{ ai_root: "/old", can_select_root: true }} busy={false} refresh={refresh} />);
  await user.click(screen.getByRole("button", { name: "选择目录" }));
  await user.click(screen.getByRole("button", { name: "浏览服务器" }));
  await user.click(await screen.findByRole("button", { name: "选择此目录" }));
  await user.type(screen.getByLabelText("服务器绝对路径"), "/new");
  await user.click(screen.getByRole("button", { name: "核对目录" }));
  expect(api.register).toHaveBeenCalledWith("/srv/new");
  expect(api.manage).not.toHaveBeenCalled();
  await user.click(await screen.findByRole("button", { name: "设置安装目录" }));
  expect(api.manage).toHaveBeenCalledWith({ path: "/srv/new", installed: false }, "/old", true);
  expect(refresh).toHaveBeenCalled();
});

it("keeps a running service in place, but allows same-directory management", async () => {
  const user = userEvent.setup();
  const status = { ai_root: "/old", can_select_root: true, management_options: [{ path: "/old", installed: true }] };
  render(<MediaDirectory status={status} busy={false} running refresh={vi.fn()} />);
  await user.click(screen.getByRole("button", { name: "选择目录" }));
  const path = screen.getByLabelText("服务器绝对路径");
  await user.clear(path);
  await user.type(path, "/new");
  expect((screen.getByRole("button", { name: "核对目录" }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText("媒体服务仍在运行，请先停止后再切换目录")).toBeTruthy();
  await user.clear(path);
  await user.type(path, "/old");
  await user.click(screen.getByRole("button", { name: "核对目录" }));
  expect(api.register).not.toHaveBeenCalled();
  await user.click(await screen.findByRole("button", { name: /^取消$/ }));
  expect(api.manage).not.toHaveBeenCalled();
});

it("rejects a stale directory draft without submitting", async () => {
  const user = userEvent.setup();
  const refresh = vi.fn();
  const { rerender } = render(<MediaDirectory status={{ ai_root: "/old", can_select_root: true }} busy={false} refresh={refresh} />);
  await user.click(screen.getByRole("button", { name: "选择目录" }));
  rerender(<MediaDirectory status={{ ai_root: "/changed", can_select_root: true }} busy={false} refresh={refresh} />);
  expect(screen.getByText("当前目录已变化，请关闭后重新选择")).toBeTruthy();
  expect((screen.getByRole("button", { name: "核对目录" }) as HTMLButtonElement).disabled).toBe(true);
  expect(api.manage).not.toHaveBeenCalled();
});

it("keeps external deployment paths visible without management actions", () => {
  render(<MediaDirectory status={{ ai_root: "/container/runtime", layout: "docker", can_select_root: true }} busy={false} refresh={vi.fn()} />);
  expect(screen.getByText("/container/runtime")).toBeTruthy();
  expect(screen.getByText("外部管理")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "选择目录" })).toBeNull();
});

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


it("offers recovery only for a server-authorized recheck, never resumes installation", async () => {
  api.installLatest.mockResolvedValue({job_id:"interrupted",phase:"failed",recovery_state:"requires_recheck",allowed_actions:["recheck"],updated_at:1700000000,progress_percent:100});
  const user = userEvent.setup();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path:"*", element:<DraftProtectionProvider><AiConfigChromeProvider search="" setSearch={()=>undefined}><AiConfigMediaSection/></AiConfigChromeProvider></DraftProtectionProvider> }], { initialEntries:["/media?panel=service"] });
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router}/></QueryClientProvider>);
  const recheck = await screen.findByRole("button",{name:"复检安装结果"});
  expect(screen.getByText("安装中断，待复检")).toBeTruthy();
  expect(api.install).not.toHaveBeenCalled(); expect(api.probe).not.toHaveBeenCalled();
  expect(screen.queryByRole("button",{name:"恢复安装"})).toBeNull();
  await user.click(recheck);
  await waitFor(()=>expect(api.recheck).toHaveBeenCalledWith("interrupted"));
  expect(api.install).not.toHaveBeenCalled();
});


it("asks before recovering the interrupted install configuration and never restarts", async () => {
  api.installLatest.mockResolvedValue({job_id:"interrupted",phase:"failed",recovery_state:"requires_recheck",allowed_actions:["recover_config"],updated_at:1700000000,progress_percent:50});
  const user = userEvent.setup();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path:"*", element:<DraftProtectionProvider><AiConfigChromeProvider search="" setSearch={()=>undefined}><AiConfigMediaSection/></AiConfigChromeProvider></DraftProtectionProvider> }], { initialEntries:["/media?panel=service"] });
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router}/></QueryClientProvider>);
  await user.click(await screen.findByRole("button",{name:"回退本次配置"}));
  expect(api.recoverConfig).not.toHaveBeenCalled();
  expect(await screen.findByText("仅恢复本次安装修改的配置；不会重启媒体服务或 Bot")).toBeTruthy();
  await user.click(screen.getByRole("button",{name:"确认回退"}));
  await waitFor(()=>expect(api.recoverConfig).toHaveBeenCalledWith("interrupted"));
  expect(api.install).not.toHaveBeenCalled();
});

it("blocks install when deferred config is unresolved even before a rollback action is available", async () => {
  api.installLatest.mockResolvedValue({job_id:"interrupted",phase:"failed",recovery_state:"requires_recheck",recovery_blocked:"config_pending",allowed_actions:["recheck"],updated_at:1700000000});
  const queryClient=new QueryClient({defaultOptions:{queries:{retry:false}}});
  const router=createMemoryRouter([{path:"*",element:<DraftProtectionProvider><AiConfigChromeProvider search="" setSearch={()=>undefined}><AiConfigMediaSection/></AiConfigChromeProvider></DraftProtectionProvider>}],{initialEntries:["/media?panel=service"]});
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router}/></QueryClientProvider>);
  expect(await screen.findByText("本次配置待处理；复检或回退完成前不可再次安装或启停")).toBeTruthy();
  expect((screen.getByRole("button",{name:"下载并安装"}) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole("button",{name:"复检安装结果"}) as HTMLButtonElement).disabled).toBe(false);
  expect(screen.queryByRole("button",{name:"回退本次配置"})).toBeNull();
});

it("shows the dedicated Redis plan before confirmation and keeps the confirmed plan ID", async () => {
  api.runtime.mockResolvedValue({ running: false, can_manage: false, health: { ok: false } });
  api.plan.mockResolvedValue({ plan_id:"with-redis", expires_at:Date.now()/1000+100, steps:["redis","bootstrap"], blocked_reasons:[], starts_runtime:true, redis:{source:"will_create",reason_code:"redis_managed_create",package_version:"8.0.2-3+deb13u3"} });
  api.open.mockReturnValue(new StubEventSource());
  const user = userEvent.setup();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path:"*", element:<DraftProtectionProvider><AiConfigChromeProvider search="" setSearch={()=>undefined}><AiConfigMediaSection/></AiConfigChromeProvider></DraftProtectionProvider> }], { initialEntries:["/media?panel=sing"] });
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router}/></QueryClientProvider>);
  await user.click(await screen.findByRole("button",{name:"安装并启动媒体服务"}));
  expect(await screen.findByText("将创建专用 Redis；版本 8.0.2-3+deb13u3；确认后创建本机专用实例")).toBeTruthy();
  expect(screen.getByText("步骤：准备专用 Redis → 准备依赖")).toBeTruthy();
  expect(api.install).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button",{name:"确认安装"}));
  await waitFor(()=>expect(api.install).toHaveBeenCalledWith(expect.objectContaining({plan_id:"with-redis"})));
});

it("shows Redis recovery from latest snapshot, without arbitrary reason or version data", async () => {
  api.installLatest.mockResolvedValue({job_id:"redis-interrupted",phase:"failed",recovery_state:"requires_recheck",allowed_actions:["recheck"],updated_at:1700000000,steps:[{step:"redis",status:"intent"}],result:{redis:{source:"needs_recheck",reason_code:"redis://user:secret@localhost",package_version:"redis://secret@localhost"}}});
  const user = userEvent.setup();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path:"*", element:<DraftProtectionProvider><AiConfigChromeProvider search="" setSearch={()=>undefined}><AiConfigMediaSection/></AiConfigChromeProvider></DraftProtectionProvider> }], { initialEntries:["/media?panel=service"] });
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router}/></QueryClientProvider>);
  expect(await screen.findByText("Redis 需要复检")).toBeTruthy();
  expect(screen.getByText("准备专用 Redis：待核验")).toBeTruthy();
  expect(document.body.textContent).not.toContain("secret");
  await user.click(screen.getByRole("button",{name:"复检安装结果"}));
  await waitFor(()=>expect(api.recheck).toHaveBeenCalledWith("redis-interrupted"));
  expect(api.install).not.toHaveBeenCalled();
});

it("does not confirm a Redis-blocked installation", async () => {
  api.runtime.mockResolvedValue({ running:false, can_manage:false, health:{ok:false} });
  api.plan.mockResolvedValue({plan_id:"redis-blocked",expires_at:Date.now()/1000+100,steps:[],blocked_reasons:["媒体 Redis 预检未通过"],starts_runtime:false,redis:{source:"external_required",reason_code:"redis_package_unavailable",package_version:null},preflight:[{id:"redis",label:"媒体 Redis",status:"missing",required:true,reason:"缺少外部连接"}]});
  const user = userEvent.setup();
  const queryClient = new QueryClient({defaultOptions:{queries:{retry:false}}});
  const router = createMemoryRouter([{path:"*",element:<DraftProtectionProvider><AiConfigChromeProvider search="" setSearch={()=>undefined}><AiConfigMediaSection/></AiConfigChromeProvider></DraftProtectionProvider>}],{initialEntries:["/media?panel=sing"]});
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router}/></QueryClientProvider>);
  await user.click(await screen.findByRole("button",{name:"安装并启动媒体服务"}));
  expect(await screen.findByText("需要外部 Redis；当前平台无可信软件包；配置外部 Redis")).toBeTruthy();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(api.install).not.toHaveBeenCalled();
});

it("groups both connection directions while preserving callback deep links and independent actions", async () => {
  api.config.mockResolvedValue({ base_url: "http://127.0.0.1:9099", api_prefix: "/api", timeout_sec: 8 });
  api.runtime.mockResolvedValue({
    running: true, can_manage: true, health: { ok: true },
    callback: { host: "127.0.0.1", port: 8088, expected_host: "127.0.0.1", expected_port: 7969, aligned: false, can_edit: true, probe: { ok: false } },
  });
  const user = userEvent.setup();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: "*", element: <DraftProtectionProvider><AiConfigChromeProvider search="" setSearch={() => undefined}><AiConfigMediaSection /></AiConfigChromeProvider></DraftProtectionProvider> }], { initialEntries: ["/media?panel=service#media-callback-runtime"] });
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
  const callback = await screen.findByRole("region", { name: "回调（AI → Bot）" });
  const connection = document.getElementById("media-connect-runtime")!;
  expect(connection.contains(callback)).toBe(true);
  expect(callback.id).toBe("media-callback-runtime");
  expect(callback.classList.contains("plugin-config-group-card")).toBe(false);
  expect((within(connection).getByLabelText("服务地址") as HTMLInputElement).value).toBe("http://127.0.0.1:9099");
  expect(within(callback).getByText("地址未对齐")).toBeTruthy();
  expect(within(callback).getByText("回调探活失败")).toBeTruthy();
  expect(within(callback).queryByLabelText("CALLBACK_HOST")).toBeNull();
  expect(api.callback).not.toHaveBeenCalled();
  await user.click(within(connection).getByRole("button", { name: "测试连通" }));
  await waitFor(() => expect(api.testConnection).toHaveBeenCalledTimes(1));
  expect(api.callback).not.toHaveBeenCalled();
  await user.click(within(callback).getByRole("button", { name: "高级" }));
  expect((within(callback).getByLabelText("CALLBACK_HOST") as HTMLInputElement).value).toBe("127.0.0.1");
  const port = within(callback).getByLabelText("CALLBACK_PORT");
  await user.clear(port);
  await user.type(port, "7969");
  await user.click(within(callback).getByRole("button", { name: "保存并重启 media" }));
  await waitFor(() => expect(api.callback).toHaveBeenCalledWith({ host: "127.0.0.1", port: 7969, restart_media: true }));
  expect(api.saveConfig).not.toHaveBeenCalled();
});
