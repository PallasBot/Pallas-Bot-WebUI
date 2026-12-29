// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import UpdatePage from "@/pages/UpdatePage";

vi.mock("@/api/uiPreferences", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/uiPreferences")>()),
  fetchMiSansStatus: vi.fn(async () => ({ status: "ready" })),
}));

const api = vi.hoisted(() => ({
  official: vi.fn(),
  community: vi.fn(),
  updateOfficial: vi.fn(),
  updateCommunity: vi.fn(),
  confirm: vi.fn(),
  putConfig: vi.fn(),
  fetchConfig: vi.fn(),
  waitJob: vi.fn(),
}));

vi.mock("@/api/fullConsole", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/fullConsole")>()),
  fetchGitMirrorInfo: vi.fn(async () => ({
    preferred_id: "github", available_mirrors: [{ id: "github", label: "GitHub", type: "default" }], targets: [], plugins: [],
  })),
  fetchUpdateApplyJobActive: vi.fn(async () => null),
  fetchUpdateCheckAll: vi.fn(async () => ({ webui: {}, bot: {}, plugins: [] })),
  fetchWebuiAutoUpdateStatus: vi.fn(async () => ({})),
  fetchInstances: vi.fn(async () => ({ nonebot_bots: [], db_bot_configs: [], bot_profiles: {} })),
}));
vi.mock("@/api/console", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/console")>()),
  fetchAiInstallStatus: vi.fn(async () => ({})),
  fetchPluginConfig: api.fetchConfig,
  putPluginConfig: api.putConfig,
}));
vi.mock("@/api/consoleApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/consoleApi")>()),
  fetchOfficialExtensions: api.official,
  fetchCommunityPluginStore: api.community,
  updateOfficialExtensionAsync: api.updateOfficial,
  updateCommunityPluginAsync: api.updateCommunity,
}));
vi.mock("@/hooks/useConsoleConfirm", () => ({
  useConsoleConfirm: () => ({ confirm: api.confirm, confirmDialog: null }),
}));
vi.mock("@/hooks/useBotFavorites", () => ({
  useBotFavorites: () => ({ favorites: new Set<number>() }),
}));
vi.mock("@/components/BotGitUpdatePanel", () => ({ default: () => null }));
vi.mock("@/components/PluginVersionDialog", () => ({
  default: ({ title, onOpenChange }: { title: string; onOpenChange: (open: boolean) => void }) => (
    <div role="dialog" aria-label={title}><button onClick={() => onOpenChange(false)}>关闭</button></div>
  ),
}));
vi.mock("@/utils/pluginStoreJobStream", () => ({
  waitForPluginStoreJob: api.waitJob,
}));
vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  api.official.mockResolvedValue([
    { package: "official", display_name: "官方唱歌", pip_installed: true, installed_ref: "1.0", latest_ref: "2.0", has_update: true, can_update: true },
    { package: "locked", display_name: "锁定功能", pip_installed: true, installed_ref: "1.0", latest_ref: "2.0", has_update: true, can_update: true, locked: true, locked_version: "1.0" },
    { package: "absent", display_name: "未安装", pip_installed: false },
  ]);
  api.community.mockResolvedValue({ plugins: [
    { plugin_id: "community", name: "社区功能", local_installed: true, installed_version: "1.0", index_version: "2.0", has_update: true, can_update: true, repository_url: "https://example.invalid/project", min_pallas_version: "4.5", cover: "https://example.invalid/cover.png" },
    { plugin_id: "restricted", name: "受限功能", local_installed: true, has_update: true, can_update: false },
    { plugin_id: "unknown", name: "未知版本", local_installed: true, has_update: null },
  ]});
  api.updateOfficial.mockResolvedValue({ job_id: "official-job" });
  api.updateCommunity.mockResolvedValue({ job_id: "community-job" });
  api.confirm.mockResolvedValue(true);
  api.putConfig.mockResolvedValue({ revision: "rev2" });
  api.fetchConfig.mockResolvedValue({ revision: "rev1", fields: [{ name: "pallas_protocol_github_token", current: "old-fixture-secret" }] });
  api.waitJob.mockResolvedValue({ type: "complete", message: "成功", result: { version: "2.0", needs_restart: true } });
});
afterEach(cleanup);

function renderPage(qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/update?tab=plugins"]}><UpdatePage /></MemoryRouter>
    </QueryClientProvider>,
  );
}

it("direct entry uses a unified installed list, filter, search, lock and version details controls", async () => {
  const user = userEvent.setup();
  renderPage();
  expect(await screen.findByText("官方唱歌")).toBeTruthy();
  expect(screen.getByRole("tab", { name: "插件版本" }).getAttribute("aria-selected")).toBe("true");
  expect(screen.queryByRole("button", { name: /^检查更新$/ })).toBeNull();
  const refresh = screen.getByRole("button", { name: "刷新插件版本" });
  expect(refresh.closest(".page-masthead")).toBeTruthy();
  await user.click(refresh);
  await waitFor(() => expect(api.official).toHaveBeenCalledTimes(2));
  expect(api.community).toHaveBeenCalledTimes(2);
  expect(screen.queryByText("未安装")).toBeNull();
  const list = screen.getByRole("list", { name: "已安装插件版本" });
  expect(document.querySelector(".page-viewport .page-viewport")).toBeNull();
  expect(within(list).getAllByRole("listitem")).toHaveLength(5);
  expect(screen.getByText("最低 Bot ≥ 4.5")).toBeTruthy();
  expect(document.querySelector('img[src*="example.invalid"]')).toBeNull();
  expect((screen.getByRole("button", { name: "更新：锁定功能" }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole("button", { name: "更新：受限功能" }) as HTMLButtonElement).disabled).toBe(true);
  await user.click(screen.getByRole("button", { name: "选择版本：社区功能" }));
  expect(screen.getByRole("dialog", { name: "社区功能" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "关闭" }));
  await user.click(screen.getByRole("tab", { name: "已锁定 1" }));
  expect(within(list).getAllByRole("listitem")).toHaveLength(1);
  await user.click(screen.getByRole("tab", { name: "全部 5" }));
  await user.type(screen.getByRole("searchbox", { name: "搜索已安装插件" }), "official");
  expect(within(list).getAllByRole("listitem")).toHaveLength(1);
  expect(screen.getByText("官方唱歌")).toBeTruthy();
});

it("batch updates preserve confirmation and eligibility, independent of displayed filter", async () => {
  const user = userEvent.setup();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderPage(qc);
  const batch = await screen.findByRole("button", { name: "全部更新（2）" });
  await user.click(screen.getByRole("tab", { name: "已锁定 1" }));
  await user.click(screen.getByRole("combobox", { name: "插件类型" }));
  await user.click(screen.getByRole("option", { name: "官方扩展" }));
  expect(within(screen.getByRole("list", { name: "已安装插件版本" })).getAllByRole("listitem")).toHaveLength(1);
  api.confirm.mockResolvedValueOnce(false);
  await user.click(batch);
  expect(api.updateOfficial).not.toHaveBeenCalled();
  expect(api.updateCommunity).not.toHaveBeenCalled();
  api.official.mockResolvedValueOnce([
    { package: "official", display_name: "官方唱歌", pip_installed: true, installed_ref: "2.0", latest_ref: "2.0", has_update: false, can_update: true },
    { package: "locked", display_name: "锁定功能", pip_installed: true, installed_ref: "1.0", latest_ref: "2.0", has_update: true, can_update: true, locked: true },
  ]);
  api.community.mockResolvedValueOnce({ plugins: [
    { plugin_id: "community", name: "社区功能", local_installed: true, installed_version: "2.0", index_version: "2.0", has_update: false, can_update: true },
  ] });
  await user.click(batch);
  await waitFor(() => expect(api.updateCommunity).toHaveBeenCalledTimes(1));
  expect(api.updateOfficial).toHaveBeenCalledExactlyOnceWith("official", { restart: false });
  expect(api.updateCommunity).toHaveBeenCalledExactlyOnceWith("community", {
    restart: false, backup: true, repositoryUrl: "https://example.invalid/project",
  });
  expect(await screen.findByRole("button", { name: "全部更新（0）" })).toBeTruthy();
  expect(screen.getByRole("tab", { name: "有更新 1" })).toBeTruthy();
  expect(qc.getQueryData(["plugins-official-extensions", "nav-notice"])).toEqual(expect.arrayContaining([
    expect.objectContaining({ package: "official", installed_ref: "2.0", has_update: false }),
  ]));
  expect(qc.getQueryData(["plugins-community-store", "nav-notice"])).toEqual(expect.objectContaining({ plugins: [
    expect.objectContaining({ plugin_id: "community", installed_version: "2.0", has_update: false }),
  ] }));
});

it("single update distinguishes installed version from pending restart", async () => {
  const user = userEvent.setup();
  renderPage();
  const row = (await screen.findByText("官方唱歌")).closest("li")!;
  api.official.mockResolvedValueOnce([
    { package: "official", display_name: "官方唱歌", pip_installed: true, installed_ref: "2.0", latest_ref: "2.0", has_update: false, can_update: true },
  ]);
  await user.click(within(row).getByRole("button", { name: "更新：官方唱歌" }));
  await within(row).findByText("已是最新");
  expect(within(row).getByText("待重启")).toBeTruthy();
  expect(within(row).getAllByText("2.0")).toHaveLength(2);
  expect((within(row).getByRole("button", { name: "更新：官方唱歌" }) as HTMLButtonElement).disabled).toBe(true);
});

it("does not claim a version is installed when the refreshed server list stays stale", async () => {
  const user = userEvent.setup();
  renderPage();
  const row = (await screen.findByText("官方唱歌")).closest("li")!;
  await user.click(within(row).getByRole("button", { name: "更新：官方唱歌" }));
  await within(row).findByText("版本待确认");
  expect(within(row).getByText("1.0")).toBeTruthy();
  expect((within(row).getByRole("button", { name: "更新：官方唱歌" }) as HTMLButtonElement).disabled).toBe(true);
  expect(await screen.findByRole("button", { name: "全部更新（1）" })).toBeTruthy();
  api.official.mockResolvedValueOnce([
    { package: "official", display_name: "官方唱歌", pip_installed: true, installed_ref: "2.0", latest_ref: "2.0", has_update: false, can_update: true },
  ]);
  await user.click(screen.getByRole("button", { name: "刷新插件版本" }));
  await within(row).findByText("已是最新");
  expect(within(row).queryByText("版本待确认")).toBeNull();
});

it("separates plugin search from GitHub credential editing and preserves deliberate submit", async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByText("官方唱歌");
  const search = screen.getByRole("searchbox", { name: "搜索已安装插件" }) as HTMLInputElement;
  expect(search.autocomplete).toBe("off");
  expect(search.name).toBe("installed-plugin-search");
  expect(search.form?.getAttribute("autocomplete")).toBe("off");

  expect(screen.queryByLabelText("GitHub 访问令牌")).toBeNull();
  expect(api.fetchConfig).not.toHaveBeenCalled();
  await user.type(search, "official{Enter}");
  expect(api.putConfig).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "网络与镜像" }));
  const section = await screen.findByRole("region", { name: "GitHub 令牌配置" });
  expect(await within(section).findByText("已配置")).toBeTruthy();
  expect(within(section).queryByLabelText("GitHub 访问令牌")).toBeNull();
  await user.click(within(section).getByRole("button", { name: /GitHub 令牌/ }));
  expect(within(section).getByRole("link", { name: "创建令牌" }).getAttribute("href")).toBe("https://github.com/settings/personal-access-tokens/new");
  const token = within(section).getByLabelText("GitHub 访问令牌") as HTMLInputElement;
  expect(token.value).toBe("");
  expect(token.type).toBe("password");
  expect(token.autocomplete).toBe("new-password");
  expect(token.name).toBe("github-access-token");
  expect(token.form?.getAttribute("autocomplete")).toBe("off");
  expect(token.form).not.toBe(search.form);
  await user.type(token, "ghp_test_fixture{Enter}");
  expect(search.value).toBe("official");
  expect(api.putConfig).not.toHaveBeenCalled();
  await user.click(within(section).getByRole("button", { name: "显示内容" }));
  expect(token.type).toBe("text");
  expect(token.autocomplete).toBe("new-password");
  await user.click(within(section).getByRole("button", { name: "保存令牌" }));
  await waitFor(() => expect(api.putConfig).toHaveBeenCalledExactlyOnceWith("pb_protocol", {
    pallas_protocol_github_token: "ghp_test_fixture",
  }, "rev1"));
  expect(search.value).toBe("official");
  await waitFor(() => expect(token.value).toBe(""));
  expect(token.type).toBe("password");
  api.confirm.mockResolvedValueOnce(false);
  await user.click(within(section).getByRole("button", { name: "清除" }));
  expect(api.putConfig).toHaveBeenCalledTimes(1);
  await user.click(within(section).getByRole("button", { name: "清除" }));
  await waitFor(() => expect(api.putConfig).toHaveBeenLastCalledWith("pb_protocol", { pallas_protocol_github_token: "" }, "rev2"));
  expect(await within(section).findByText("未配置")).toBeTruthy();
});


it("keeps a new token draft on save failure and refreshes the revision before retry", async () => {
  const user = userEvent.setup();
  api.putConfig.mockRejectedValueOnce(new Error("fixture error must not expose a token"));
  renderPage();
  await screen.findByText("官方唱歌");
  await user.click(screen.getByRole("button", { name: "网络与镜像" }));
  const section = await screen.findByRole("region", { name: "GitHub 令牌配置" });
  await within(section).findByText("已配置");
  await user.click(within(section).getByRole("button", { name: /GitHub 令牌/ }));
  const token = within(section).getByLabelText("GitHub 访问令牌") as HTMLInputElement;
  await user.type(token, "fixture-next-token");
  await user.click(within(section).getByRole("button", { name: "保存令牌" }));
  expect((await within(section).findByRole("alert")).textContent).toContain("刷新配置后重试");
  expect(within(section).queryByText(/fixture error/)).toBeNull();
  expect(token.value).toBe("fixture-next-token");
  expect((within(section).getByRole("button", { name: "保存令牌" }) as HTMLButtonElement).disabled).toBe(true);
  api.fetchConfig.mockResolvedValueOnce({ revision: "rev2", fields: [{ name: "pallas_protocol_github_token", current: "another-token" }] });
  await user.click(within(section).getByRole("button", { name: "刷新配置" }));
  await within(section).findByText("已配置");
  expect(token.value).toBe("fixture-next-token");
  await user.click(within(section).getByRole("button", { name: "保存令牌" }));
  await waitFor(() => expect(api.putConfig).toHaveBeenLastCalledWith("pb_protocol", { pallas_protocol_github_token: "fixture-next-token" }, "rev2"));
});
