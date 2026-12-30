// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { createMemoryRouter, Outlet, RouterProvider, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  fetchPlugins,
  invalidateBotsCache,
  invalidateInstancesCache,
  invalidatePluginsCache,
  peekHomeOverviewCache,
} from "@/api/consoleApi";
import type { PluginConfigData } from "@/api/console";
import type { InstancesData, PluginRow, SystemData } from "@/api/pallasTypes";
import PluginConfigWorkspace from "@/components/PluginConfigWorkspace";
import { DraftProtectionProvider } from "@/components/DraftProtection";
import HomePage from "@/pages/HomePage";
import { fetchSystem, fetchUpdateCheckAll, fetchWebuiAutoUpdateStatus } from "@/api/fullConsole";
import PluginsPage from "@/pages/PluginsPage";
import InstancesPage from "@/pages/InstancesPage";

const network = vi.hoisted(() => ({ openapiGet: vi.fn(), openapiPut: vi.fn(), httpGet: vi.fn() }));

vi.mock("@/api/consoleOpenapiClient", () => ({
  consoleOpenapiDelete: vi.fn(),
  consoleOpenapiGet: network.openapiGet,
  consoleOpenapiPatch: vi.fn(),
  consoleOpenapiPost: vi.fn(),
  consoleOpenapiPut: network.openapiPut,
}));

vi.mock("@/api/http", () => ({
  DB_BACKUP_TIMEOUT_MS: 10,
  DB_HEAVY_READ_TIMEOUT_MS: 20,
  axiosErrorDetail: (error: unknown) => error instanceof Error ? error.message : String(error),
  http: { delete: vi.fn(), get: network.httpGet, patch: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

vi.mock("@/api/console", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/console")>()),
  fetchCommunityPluginStore: vi.fn(async () => ({ plugins: [] })),
  fetchOfficialExtensions: vi.fn(async () => []),
}));

vi.mock("@/api/fullConsole", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/fullConsole")>()),
  fetchCommunityStats: vi.fn(async () => ({})),
  fetchConsoleDailyStats: vi.fn(async () => ({})),
  fetchFriendList: vi.fn(async () => ({})),
  fetchGroupList: vi.fn(async () => ({})),
  fetchMessageStats: vi.fn(async () => ({})),
  fetchPluginRunStats: vi.fn(async () => ({})),
  fetchPluginsGlobalDisable: vi.fn(async () => ({
    disabled_plugins: [],
    revision: "test",
    protected_plugins: [],
  })),
  fetchRequestOverview: vi.fn(async () => ({})),
  fetchSystem: vi.fn(async () => ({})),
  fetchUpdateCheckAll: vi.fn(async () => ({})),
  fetchWebuiAutoUpdateStatus: vi.fn(async () => ({})),
}));

function catalogRow(name: string, metadata: PluginRow["metadata"] = null): PluginRow {
  return {
    name,
    nb_plugin_name: name,
    module: name,
    resolved_plugin_id: name,
    resolved_module: name,
    metadata,
    load_role: "hub",
    loaded_in_process: true,
    has_config: true,
    configurable: true,
    help_visible: true,
    help_ignored: false,
    help_hidden: false,
    globally_disabled: false,
    global_disable_protected: false,
    plugin_source: "core",
    plugin_source_dir: null,
    plugin_version: null,
    extra_package: null,
    uninstallable: false,
    uninstall_kind: null,
    uninstall_target: null,
    deps_missing: [],
    avatar: null,
    icon: null,
    cover: null,
    catalog_process_role: "unified",
    expected_in_catalog_process: true,
  };
}

function emptyInstances(): InstancesData {
  return {
    nonebot_bots: [],
    db_bot_configs: [],
    pallas_protocol: null,
    protocol_extension: {
      installed: false,
      package: "pallas-plugin-protocol",
      uv_extra: null,
      install_cli: null,
      activation_policy: null,
      repository_url: null,
    },
    bot_profiles: {},
  };
}

let pluginRows: PluginRow[] = [catalogRow("before")];
let instanceData: InstancesData = emptyInstances();
let configData: PluginConfigData = {
  plugin: "demo",
  module: "demo",
  fields: [{
    name: "display_name",
    kind: "string",
    required: false,
    description: "",
    env_key: "DEMO_DISPLAY_NAME",
    default: "",
    current: "before",
  }],
};

function CatalogProbe() {
  const query = useQuery({ queryKey: ["plugins"], queryFn: () => fetchPlugins() });
  return <output data-testid="catalog-probe">{(query.data || []).map((row) => row.name).join(",")}</output>;
}

function RouteButtons() {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={() => navigate("/")}>前往首页</button>
      <button type="button" onClick={() => navigate("/plugins")}>前往插件管理</button>
    </>
  );
}

function FilterRouteProbe() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="current-location">{location.pathname}{location.search}{location.hash}</output>
      <button
        type="button"
        onClick={() => navigate({
          pathname: location.pathname,
          search: "?keep=yes&q=changed&category=core",
          hash: location.hash,
        }, { replace: true })}
      >
        更新筛选参数
      </button>
    </>
  );
}

function renderPage(path: string, page: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: "*", element: page }], { initialEntries: [path] });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return queryClient;
}

beforeEach(() => {
  vi.clearAllMocks();
  invalidatePluginsCache();
  invalidateInstancesCache();
  invalidateBotsCache();
  pluginRows = [catalogRow("before")];
  instanceData = emptyInstances();
  configData = {
    plugin: "demo",
    module: "demo",
    fields: [{
      name: "display_name",
      kind: "string",
      required: false,
      description: "",
      env_key: "DEMO_DISPLAY_NAME",
      default: "",
      current: "before",
    }],
  };
  network.openapiGet.mockImplementation((url: string) => {
    if (url === "/plugins") return Promise.resolve(pluginRows);
    if (url === "/instances") return Promise.resolve(instanceData);
    if (url === "/plugins/demo/config") return Promise.resolve(configData);
    if (url === "/plugins/global-disable") {
      return Promise.resolve({ disabled_plugins: [], revision: "test", protected_plugins: [] });
    }
    throw new Error(`Unexpected GET ${url}`);
  });
  network.openapiPut.mockResolvedValue({ plugin: "test", module: "test", fields: [] });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("PluginsPage refresh bypasses the module snapshot and renders the new directory", async () => {
  const user = userEvent.setup();
  renderPage("/plugins", <PluginsPage />);
  await screen.findByRole("heading", { name: "before" });

  pluginRows = [catalogRow("after")];
  await user.click(screen.getByRole("button", { name: "刷新" }));

  await screen.findByRole("heading", { name: "after" });
  expect(network.openapiGet.mock.calls.filter(([url]) => url === "/plugins")).toHaveLength(2);
});

it("counts only matching plugin issues and restores totals when filters clear", async () => {
  const user = userEvent.setup();
  pluginRows = [
    { ...catalogRow("alpha"), deps_missing: ["a", "b"] },
    { ...catalogRow("beta"), loaded_in_process: false },
  ];
  renderPage("/plugins", <PluginsPage />);
  await screen.findByText("待处理 2");
  await user.type(screen.getByRole("searchbox", { name: "搜索插件" }), "alpha");
  await screen.findByText("待处理 1");
  await user.click(screen.getByRole("button", { name: "清除筛选" }));
  await screen.findByText("待处理 2");
});

it("restores plugin filters from the URL and leaves a dirty editor alone on same-path filter changes", async () => {
  const user = userEvent.setup();
  pluginRows = [catalogRow("demo", { name: "Demo" })];
  configData = {
    plugin: "demo",
    module: "demo",
    fields: [{
      name: "display_name",
      kind: "string",
      required: false,
      description: "",
      env_key: "DEMO_DISPLAY_NAME",
      label: "Display name",
      default: "",
      current: "before",
    }],
  };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [{
      path: "/",
      element: <DraftProtectionProvider><Outlet /></DraftProtectionProvider>,
      children: [
        { path: "plugins", element: <><FilterRouteProbe /><PluginsPage /></> },
        { path: "plugins/:name", element: <><FilterRouteProbe /><PluginsPage /></> },
        { path: "instances", element: <h1>Instances route</h1> },
      ],
    }],
    { initialEntries: ["/plugins?keep=yes&q=demo&category=core#section"] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  await screen.findByRole("heading", { name: "Demo" });
  expect((screen.getByRole("searchbox", { name: "搜索插件" }) as HTMLInputElement).value).toBe("demo");
  expect(screen.getByRole("combobox", { name: "插件分类" }).textContent).toContain("内置");

  await user.type(screen.getByRole("searchbox", { name: "搜索插件" }), "missing");
  await user.click(screen.getByRole("button", { name: "重置筛选" }));
  expect(screen.getByTestId("current-location").textContent).toBe("/plugins?keep=yes#section");
  await router.navigate("/plugins?keep=yes&q=demo&category=core#section");
  await screen.findByDisplayValue("demo");

  await user.clear(screen.getByRole("searchbox", { name: "搜索插件" }));
  await user.type(screen.getByRole("searchbox", { name: "搜索插件" }), "dem");
  expect(screen.getByTestId("current-location").textContent).toBe(
    "/plugins?keep=yes&category=core&q=dem#section",
  );

  await user.click(screen.getByRole("button", { name: "配置" }));
  await screen.findByDisplayValue("before");
  expect(screen.getByTestId("current-location").textContent).toBe(
    "/plugins/demo?keep=yes&category=core&q=dem#section",
  );
  await user.click(screen.getByRole("button", { name: "关闭" }));
  await waitFor(() => {
    expect(screen.getByTestId("current-location").textContent).toBe(
      "/plugins?keep=yes&category=core&q=dem#section",
    );
  });

  await user.click(screen.getByRole("button", { name: "配置" }));
  const editor = await screen.findByDisplayValue("before");
  await user.clear(editor);
  await user.type(editor, "edited draft");

  void router.navigate({
    pathname: router.state.location.pathname,
    search: "?keep=yes&q=changed&category=core",
    hash: router.state.location.hash,
  }, { replace: true });
  await waitFor(() => {
    expect(screen.getByTestId("current-location").textContent).toContain("q=changed");
  });
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(screen.getByDisplayValue("edited draft")).toBeTruthy();
  expect(screen.getByTestId("current-location").textContent).toBe(
    "/plugins/demo?keep=yes&q=changed&category=core#section",
  );

  void router.navigate("/instances");
  const confirm = await screen.findByRole("alertdialog");
  await user.click(within(confirm).getByRole("button", { name: "取消" }));
  expect(screen.getByDisplayValue("edited draft")).toBeTruthy();
  expect(screen.getByTestId("current-location").textContent).toBe(
    "/plugins/demo?keep=yes&q=changed&category=core#section",
  );

  void router.navigate("/instances");
  await user.click(await screen.findByRole("button", { name: "不保存并离开" }));
  await screen.findByRole("heading", { name: "Instances route" });
  await router.navigate(-1);
  await screen.findByRole("heading", { name: "Demo" });
  expect(document.querySelector<HTMLInputElement>('input[aria-label="搜索插件"]')?.value).toBe("changed");
  expect(screen.getByTestId("current-location").textContent).toBe(
    "/plugins/demo?keep=yes&q=changed&category=core#section",
  );
});

it("removes an invalid plugin category without losing other query or hash state", async () => {
  pluginRows = [catalogRow("demo", { name: "Demo" })];
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [{ path: "*", element: <><FilterRouteProbe /><PluginsPage /></> }],
    { initialEntries: ["/plugins?keep=yes&q=demo&category=invalid#section"] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  await screen.findByRole("heading", { name: "Demo" });
  await waitFor(() => {
    expect(screen.getByTestId("current-location").textContent).toBe("/plugins?keep=yes&q=demo#section");
  });
  expect((screen.getByRole("searchbox", { name: "搜索插件" }) as HTMLInputElement).value).toBe("demo");
});

it("InstancesPage refresh bypasses both catalog snapshots and renders the new instance", async () => {
  const user = userEvent.setup();
  renderPage("/instances", <InstancesPage />);
  await waitFor(() =>
    expect((screen.getByRole("button", { name: "刷新" }) as HTMLButtonElement).disabled).toBe(false),
  );

  instanceData = {
    ...emptyInstances(),
    nonebot_bots: [{ self_id: "123456", connection_key: "test", adapter: "onebot" }],
  };
  pluginRows = [catalogRow("after")];
  await user.click(screen.getByRole("button", { name: "刷新" }));

  await screen.findByText("123456");
  expect(network.openapiGet.mock.calls.filter(([url]) => url === "/instances")).toHaveLength(2);
  expect(network.openapiGet.mock.calls.filter(([url]) => url === "/plugins")).toHaveLength(2);
});

it("BotConfigModal save reloads the real instances query with the saved config", async () => {
  const user = userEvent.setup();
  const originalConfig = {
    account: 123456,
    admins: [654321],
    auto_accept_friend: false,
    auto_accept_group: false,
    security: false,
    taken_name: {},
    drunk: {},
    disabled_plugins: [],
    community_roster_show_qq: true,
    persona: { seed: { prefs: ["warm"] }, seed_override: { prefs: ["chaotic"] } },
    account_profile_effective: {
      energy: 0,
      warmth: 0,
      mischief: 0,
      restraint: 0,
      source: "derived" as const,
    },
    group_style_enabled: true,
  };
  instanceData = { ...instanceData, db_bot_configs: [originalConfig] };
  network.openapiPut.mockImplementation((url: string, body: unknown) => {
    expect(url).toBe("/bot-configs/123456");
    const savedConfig = { ...originalConfig, ...(body as Partial<typeof originalConfig>) };
    instanceData = { ...instanceData, db_bot_configs: [savedConfig] };
    return Promise.resolve(savedConfig);
  });

  const queryClient = renderPage("/instances?admins=123456", <InstancesPage />);
  const admins = await screen.findByRole("group", { name: "管理员 QQ" });
  await waitFor(() => expect(document.activeElement).toBe(admins));
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  const selection = await screen.findByRole("checkbox", { name: "选择账号 123456" });
  selection.focus();
  await user.keyboard(" ");
  expect(selection.getAttribute("aria-checked")).toBe("true");
  const editButton = screen.getByRole("button", { name: "BOT" });
  editButton.focus();
  await user.keyboard("{Enter}");
  expect(selection.getAttribute("aria-checked")).toBe("true");
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("checkbox", { name: /复读发送失败后屏蔽/ }));
  await user.click(screen.getByRole("button", { name: "保存" }));

  await screen.findByText("开启");
  await waitFor(() => expect(network.openapiGet.mock.calls.filter(([url]) => url === "/instances")).toHaveLength(2));
  expect(network.openapiPut).toHaveBeenCalledWith(
    "/bot-configs/123456",
    expect.objectContaining({ security: true }),
  );
  expect(network.openapiPut.mock.calls.at(-1)?.[1]).not.toHaveProperty("persona");
  expect(queryClient.getQueryData(["instances"])).toEqual(instanceData);
});

it("plugin config save refetches an active catalog query after invalidating the module snapshot", async () => {
  const user = userEvent.setup();
  network.openapiPut.mockImplementation((url: string, body: unknown) => {
    expect(url).toBe("/plugins/demo/config");
    const values = (body as { values: Record<string, string> }).values;
    configData = {
      ...configData,
      fields: configData.fields.map((field) => ({ ...field, current: values[field.name] })),
    };
    pluginRows = [catalogRow("after", { name: "After save" })];
    return Promise.resolve(configData);
  });

  const queryClient = renderPage(
    "/",
    <>
      <CatalogProbe />
      <PluginConfigWorkspace pluginName="demo" compact initialPluginRow={pluginRows[0]} />
    </>,
  );
  await screen.findByText("before");
  const field = screen.getByDisplayValue("before") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "updated");
  await user.click(screen.getByRole("button", { name: "保存配置" }));

  await screen.findByText("after");
  expect(network.openapiGet.mock.calls.filter(([url]) => url === "/plugins")).toHaveLength(2);
  expect(queryClient.getQueryData(["plugins"])).toEqual(pluginRows);
});

it("HomePage forced refresh synchronizes the existing plugin query caches before navigation", async () => {
  const user = userEvent.setup();
  vi.stubGlobal("__WEBUI_VERSION__", "test");
  let homePlugins = [...pluginRows];
  network.httpGet.mockImplementation((url: string) => {
    if (url === "/home/overview") {
      return Promise.resolve({
        data: {
          ok: true,
          data: {
            health: null,
            system: null,
            bots: [],
            instances: instanceData,
            plugins: homePlugins,
            message_stats: null,
            plugin_run_stats: null,
            community_stats: null,
          },
        },
      });
    }
    if (url === "/preferences/bot-favorites") {
      return Promise.resolve({ data: { ok: true, data: { initialized: true, accounts: [] } } });
    }
    throw new Error(`Unexpected HTTP GET ${url}`);
  });

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(["plugins-catalog"], pluginRows);
  const router = createMemoryRouter(
    [
      { path: "/", element: <><RouteButtons /><HomePage /></> },
      { path: "/plugins", element: <><RouteButtons /><PluginsPage /></> },
    ],
    { initialEntries: ["/plugins"] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  await screen.findByRole("heading", { name: "before" });
  expect(queryClient.getQueryData(["plugins"])).toEqual(pluginRows);
  await user.click(screen.getByRole("button", { name: "前往首页" }));
  await screen.findByRole("button", { name: "刷新账号信息与头像" });

  homePlugins = [catalogRow("after")];
  await user.click(screen.getByRole("button", { name: "刷新账号信息与头像" }));

  await waitFor(() => {
    expect(queryClient.getQueryData(["plugins"])).toEqual(homePlugins);
    expect(queryClient.getQueryData(["plugins-catalog"])).toEqual(homePlugins);
  });
  expect(peekHomeOverviewCache()?.plugins).toEqual(homePlugins);
  expect(queryClient.getQueryData(["instances"])).toEqual(instanceData);
  await user.click(screen.getByRole("button", { name: "前往插件管理" }));
  await screen.findByRole("heading", { name: "after" });
  expect(network.openapiGet.mock.calls.filter(([url]) => url === "/plugins")).toHaveLength(1);
  expect(network.openapiGet.mock.calls.filter(([url]) => url === "/instances")).toHaveLength(0);
});

it("switches plugin configuration from searchable recents without bypassing dirty draft protection", async () => {
  const user = userEvent.setup();
  localStorage.removeItem("pallas_plugin_config_recent_v1");
  pluginRows = [
    catalogRow("demo", { name: "Demo" }),
    { ...catalogRow("other", { name: "Other" }), module: "unique.module" },
  ];
  const fallback = network.openapiGet.getMockImplementation();
  network.openapiGet.mockImplementation((url: string) =>
    url === "/plugins/other/config"
      ? Promise.resolve({ ...configData, plugin: "other", module: "unique.module", fields: [{ ...configData.fields[0], current: "other baseline" }] })
      : fallback?.(url),
  );
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([
    { element: <DraftProtectionProvider><Outlet /></DraftProtectionProvider>, children: [
      { path: "plugins", element: <PluginsPage /> },
      { path: "plugins/:name", element: <PluginsPage /> },
    ] },
  ], { initialEntries: ["/plugins/demo?keep=yes&q=demo#section"] });
  render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);

  const input = await screen.findByDisplayValue("before");
  await user.clear(input);
  await user.type(input, "unsaved draft");
  const pickerButton = screen.getByRole("button", { name: "切换插件" });
  const workspace = screen.getByRole("combobox", { name: "工作区" });
  expect(screen.getByRole("combobox", { name: "帮助图分组" }).textContent).toContain("默认：");
  expect(workspace.closest(".plugin-config-dialog__head")).toBe(pickerButton.closest(".plugin-config-dialog__head"));
  const filter = screen.getByRole("searchbox", { name: "搜索配置项" });
  await user.type(filter, "missing");
  expect(screen.getByText("没有匹配的配置项")).toBeTruthy();
  expect(screen.queryByDisplayValue("unsaved draft")).toBeNull();
  await user.click(screen.getByRole("button", { name: "清除配置搜索" }));
  expect(screen.getByDisplayValue("unsaved draft")).toBeTruthy();
  await user.type(filter, "DEMO_DISPLAY_NAME");
  expect(screen.getByDisplayValue("unsaved draft")).toBeTruthy();
  await user.click(pickerButton);
  const search = await screen.findByRole("combobox", { name: "搜索要切换的插件" });
  expect(document.activeElement).toBe(search);
  const list = screen.getByRole("listbox", { name: "可切换插件" });
  expect(list.closest(".plugin-config-dialog")).toBeTruthy();
  await user.keyboard("{ArrowDown}");
  expect(document.getElementById(search.getAttribute("aria-activedescendant") || "")?.textContent).toContain("Other");
  await user.type(search, "unique.module");
  expect(screen.getAllByRole("option")).toHaveLength(1);
  await user.keyboard("{Enter}");

  const confirmation = await screen.findByRole("alertdialog");
  expect(router.state.location.pathname).toBe("/plugins/demo");
  await user.click(within(confirmation).getByRole("button", { name: "取消" }));
  expect(await screen.findByDisplayValue("unsaved draft")).toBeTruthy();
  expect(localStorage.getItem("pallas_plugin_config_recent_v1")).toBe('["demo"]');

  await user.click(screen.getByRole("button", { name: "切换插件" }));
  const second = await screen.findByRole("combobox", { name: "搜索要切换的插件" });
  await user.type(second, "other");
  await user.keyboard("{Enter}");
  await user.click(await screen.findByRole("button", { name: "不保存并离开" }));
  await screen.findByDisplayValue("other baseline");
  expect(router.state.location).toMatchObject({
    pathname: "/plugins/other",
    search: "?keep=yes&q=demo",
    hash: "#section",
  });

  const newPicker = screen.getByRole("button", { name: "切换插件" });
  await user.click(newPicker);
  const recents = await screen.findByRole("region", { name: "最近使用" });
  expect(within(recents).getAllByRole("button").map((option) => option.textContent)).toEqual(["Other", "Demo"]);
  expect(within(recents).getByRole("button", { name: "Other" }).getAttribute("aria-current")).toBe("true");
  const all = screen.getByRole("listbox", { name: "可切换插件" });
  expect(within(all).getAllByRole("option")).toHaveLength(2);
  expect(within(all).getByRole("option", { name: /Other.*unique.module/ }).getAttribute("aria-selected")).toBe("true");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(document.activeElement).toBe(newPicker));
  expect(screen.queryByRole("combobox", { name: "搜索要切换的插件" })).toBeNull();
  const currentField = await screen.findByDisplayValue("other baseline");
  await user.click(newPicker);
  await screen.findByRole("combobox", { name: "搜索要切换的插件" });
  await user.click(currentField);
  expect(screen.queryByRole("combobox", { name: "搜索要切换的插件" })).toBeNull();
  expect(document.activeElement).toBe(currentField);
  expect(network.openapiPut).not.toHaveBeenCalled();
});

it("groups visible plugins by source, moves favorites to the first group once, and keeps the source filter", async () => {
  const user = userEvent.setup();
  const favoriteKey = "pallas_fav_plugin_names_v1";
  localStorage.setItem(favoriteKey, '["official_a"]');
  try {
    pluginRows = [
      { ...catalogRow("local_a", { name: "本地样例" }), plugin_source: "local" },
      { ...catalogRow("built_in", { name: "内置样例" }), plugin_source: "bundled" },
      { ...catalogRow("official_a", { name: "官方收藏" }), plugin_source: "official" },
      { ...catalogRow("official_b", { name: "另一个官方插件" }), plugin_source: "extra" },
      { ...catalogRow("community_a", { name: "社区样例" }), plugin_source: "community" },
    ];
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createMemoryRouter([{ path: "/plugins", element: <PluginsPage /> }], {
      initialEntries: ["/plugins"],
    });
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);

    const catalog = await screen.findByRole("region", { name: "插件列表" });
    await within(catalog).findByRole("list", { name: "收藏" });
    const listNames = () => within(catalog).getAllByRole("list").map((list) =>
      document.getElementById(list.getAttribute("aria-labelledby")!)?.textContent);
    expect(listNames()).toEqual(["收藏", "内置", "官方", "社区", "本地"]);
    expect(within(catalog).getAllByRole("heading", { name: "官方收藏" })).toHaveLength(1);

    const original = screen.getByRole("button", { name: "取消收藏「官方收藏」" });
    original.focus();
    await user.keyboard("{Enter}");
    expect(within(catalog).queryByRole("list", { name: "收藏" })).toBeNull();
    const moved = within(within(catalog).getByRole("list", { name: "官方" }))
      .getByRole("button", { name: "收藏「官方收藏」" });
    expect(document.activeElement).toBe(moved);
    await user.keyboard("{Enter}");
    await within(catalog).findByRole("list", { name: "收藏" });

    await user.click(screen.getByRole("combobox", { name: "插件分类" }));
    await user.click(screen.getByRole("option", { name: "社区" }));
    expect(listNames()).toEqual(["社区"]);
    expect(router.state.location.search).toBe("?category=community");
  } finally {
    localStorage.removeItem(favoriteKey);
  }
});

it("HomePage displays container quota metrics instead of host values", async () => {
  vi.stubGlobal("__WEBUI_VERSION__", "test");
  const system: SystemData = {
    nonebot2_driver: { host: "0.0.0.0", port: 8088 },
    server_time: 7200, superuser_count: 1, plugin_count: 1, bot_count: 0, console: {},
    runtime: {
      cpu_percent: 97.3, memory: { percent: 95.9 }, cpu_model: "Host CPU",
      hostname: "pallas-container", platform: "Linux", boot_time: 1,
      docker: {
        cpu_percent: 24.5, cpu_used_cores: 0.49, cpu_limit_cores: 2,
        memory_percent: 25, memory_used: 1024 ** 3, memory_limit: 4 * 1024 ** 3,
        started_at: 3600, os: "Debian GNU/Linux 12 (bookworm)", architecture: "x86_64",
        image_version: "v4.4.9", runtime_version: "v4.5.0",
      },
    },
  };
  vi.mocked(fetchSystem).mockResolvedValueOnce(system);
  network.httpGet.mockImplementation((url: string) => {
    if (url === "/home/overview") return Promise.resolve({ data: {
      ok: true, data: {
        health: null, system, bots: [], instances: instanceData,
        plugins: pluginRows, message_stats: null, plugin_run_stats: null, community_stats: null,
      },
    } });
    if (url === "/preferences/bot-favorites") return Promise.resolve({
      data: { ok: true, data: { initialized: true, accounts: [] } },
    });
    throw new Error(`Unexpected HTTP GET ${url}`);
  });
  renderPage("/", <HomePage />);
  await screen.findByRole("heading", { name: "容器性能" });
  expect(screen.getByRole("heading", { name: "容器环境" })).toBeTruthy();
  expect(screen.getByText("24.5%")).toBeTruthy();
  expect(screen.getByText("25.00%")).toBeTruthy();
  expect(screen.getByText("已用 0.49 核 · 限额 2 核")).toBeTruthy();
  expect(screen.getByText("Debian GNU/Linux 12 (bookworm)")).toBeTruthy();
  const versionCard = screen.getByRole("heading", { name: "版本" }).closest(".home-card--ver") as HTMLElement;
  const environmentCard = screen.getByRole("heading", { name: "容器环境" }).closest(".home-card--ver") as HTMLElement;
  expect(within(versionCard).getByText("镜像版本")).toBeTruthy();
  expect(within(versionCard).getByText("容器内已安装")).toBeTruthy();
  expect(within(environmentCard).queryByText("镜像版本")).toBeNull();
  expect(within(environmentCard).queryByText("容器内已安装")).toBeNull();
  expect(within(environmentCard).getByText("架构")).toBeTruthy();
  expect(screen.queryByText("97.3%")).toBeNull();
  expect(screen.queryByText("Host CPU")).toBeNull();
});

it.each([
  { bot: true, web: false },
  { bot: false, web: true },
  { bot: true, web: true },
  { bot: false, web: false },
])("HomePage keeps version-card update links without a duplicate action strip ($bot/$web)", async ({ bot, web }) => {
  vi.stubGlobal("__WEBUI_VERSION__", "test");
  const common = { current_tag: "v4.5.1", latest_tag: "v4.6.0", release_url: "", error: null, checked_at: 100 };
  vi.mocked(fetchUpdateCheckAll).mockResolvedValueOnce({
    checked_at: 100,
    bot: { ...common, current_commit: "abcdef", has_update: bot },
    webui: { ...common, asset_url: "", has_update: web },
  });
  vi.mocked(fetchWebuiAutoUpdateStatus).mockResolvedValueOnce({
    pending_notice: { kind: "bot", tag: "v4.5.1" },
  });
  network.httpGet.mockImplementation((url: string) => {
    if (url === "/home/overview") return Promise.resolve({ data: {
      ok: true, data: {
        health: null, system: null, bots: [], instances: instanceData, plugins: pluginRows,
        message_stats: null, plugin_run_stats: null, community_stats: null,
      },
    } });
    if (url === "/preferences/bot-favorites") return Promise.resolve({
      data: { ok: true, data: { initialized: true, accounts: [] } },
    });
    throw new Error(`Unexpected HTTP GET ${url}`);
  });
  const storageKey = "pallas_home_action_dismissals_v1";
  const legacyDismissal = JSON.stringify({ "bot-update": "v4.6.0", "web-update": "v4.6.0" });
  const previous = localStorage.getItem(storageKey);
  localStorage.setItem(storageKey, legacyDismissal);
  try {
    const user = userEvent.setup();
    const queryClient = renderPage("/", <HomePage />);
    await waitFor(() => expect(queryClient.getQueryState(["update-check-all"])?.status).toBe("success"));
    const card = screen.getByRole("heading", { name: "版本" }).closest(".home-card--versions") as HTMLElement;
    const updates = within(card);
    const botLink = updates.queryByRole("link", { name: "Pallas-Bot 有更新" });
    const webLink = updates.queryByRole("link", { name: "控制台资源有更新" });
    if (bot) {
      expect(botLink?.getAttribute("href")).toBe("/update#console-update-bot");
      expect(botLink?.textContent).toBe(bot && web ? "Bot 有更新" : "有更新");
    } else expect(botLink).toBeNull();
    if (web) {
      expect(webLink?.getAttribute("href")).toBe("/update#console-update-webui");
      expect(webLink?.textContent).toBe(bot && web ? "控制台有更新" : "有更新");
    } else expect(webLink).toBeNull();
    expect(screen.queryByRole("status", { name: "可用更新" })).toBeNull();
    expect(screen.queryByRole("button", { name: /关闭.*有更新/ })).toBeNull();
    expect(localStorage.getItem(storageKey)).toBe(legacyDismissal);
    await user.click(await updates.findByRole("button", { name: "已自动更新 Bot v4.5.1" }));
    expect(screen.getByRole("link", { name: "自动更新详情" }).getAttribute("href")).toBe("/update#console-update-auto");
  } finally {
    if (previous === null) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, previous);
  }
});
