// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import BlacklistPage from "./BlacklistPage";

const api = vi.hoisted(() => ({
  groups: vi.fn(), users: vi.fn(), group: vi.fn(), putGroup: vi.fn(), putUser: vi.fn(),
  rows: vi.fn(), latest: vi.fn(), plugins: vi.fn(), governance: vi.fn(), putGovernance: vi.fn(),
  config: vi.fn(), putConfig: vi.fn(),
}));
vi.mock("@/api/fullConsole", () => ({
  fetchGroupConfigs: api.groups, fetchUserConfigs: api.users, fetchGroupConfigById: api.group,
  putGroupConfig: api.putGroup, putUserConfig: api.putUser, fetchDbTableRows: api.rows,
  fetchBlacklistAuditLatest: api.latest, fetchPlugins: api.plugins, fetchPluginGovernance: api.governance,
  putPluginGovernance: api.putGovernance, fetchPluginConfig: api.config, putPluginConfig: api.putConfig,
}));
vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: vi.fn() }));

const group = { group_id: 12345, banned: true, blocked_user_ids: [67890] };
const banAudit = { id: 1, target_type: "user", target_id: 123456, action: "ban", reason: "推广广告", operator: "u:99999", created_at: 1234 };
const groupAudit = { id: 2, target_type: "group_user", target_id: 67890, group_id: 12345, action: "ban", reason: "持续辱骂", operator: "system:rage", created_at: 2222 };

function show(path = "/blacklist") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><BlacklistPage /></MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  vi.resetAllMocks();
  api.groups.mockResolvedValue([group]);
  api.group.mockResolvedValue({ ...group, blocked_user_ids: [67890, 98765] });
  api.users.mockResolvedValue([{ user_id: 123456, banned: true }, { user_id: 222222, banned: false }]);
  api.rows.mockImplementation(async ({ table, q, limit, offset }) => ({ table, query: q, limit, offset, total: 1, rows: [banAudit] }));
  api.latest.mockResolvedValue([banAudit, groupAudit]);
  api.putGroup.mockResolvedValue(group);
  api.putUser.mockResolvedValue({});
  api.plugins.mockResolvedValue([{ name: "draw", module: "draw", metadata: { name: "牛牛画画" } }]);
  api.governance.mockResolvedValue({ blocked_user_ids: [67890] });
  api.putGovernance.mockResolvedValue({});
  api.config.mockResolvedValue({ fields: [{ name: "enable_kick_ban", kind: "bool", current: true }] });
  api.putConfig.mockResolvedValue({ fields: [{ name: "enable_kick_ban", kind: "bool", current: false }] });
});
afterEach(cleanup);

it("presents genuine current restrictions and latest recorded reasons, filters by group, and removes only the selected member", async () => {
  show();
  expect(await screen.findByText("推广广告")).toBeTruthy();
  expect(screen.getByText("持续辱骂")).toBeTruthy();
  const table = screen.getByRole("table", { name: "现行封禁" });
  expect(within(table).getAllByRole("columnheader").map(node => node.textContent?.trim()))
    .toEqual(["QQ / 群号", "范围", "封禁原因", "操作者", "时间", "操作"]);
  const entry = screen.getByText("推广广告").closest("tr")!;
  expect(within(entry).getByText("QQ 99999")).toBeTruthy();
  expect(entry.querySelector("time")?.getAttribute("title")).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  expect(screen.queryByText("222222")).toBeNull();
  fireEvent.change(screen.getByRole("searchbox", { name: "搜索现行名单" }), { target: { value: "12345" } });
  const row = screen.getByText("67890").closest("tr")!;
  fireEvent.click(within(row).getByRole("button", { name: "解禁" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByRole("textbox", { name: "操作原因" }), { target: { value: "申诉通过" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "确认解除" }));
  await waitFor(() => expect(api.putGroup).toHaveBeenCalledWith(12345, { blocked_user_ids: [98765], audit_reason: "申诉通过" }));
  expect(api.putUser).not.toHaveBeenCalled();
});

it("queries real audit records by reason and does not falsely filter when old Bot ignores search", async () => {
  show("/blacklist?tab=audit");
  await screen.findByText("推广广告");
  expect(within(screen.getByRole("table", { name: "黑名单审计" })).getAllByRole("columnheader").map(node => node.textContent?.trim()))
    .toEqual(["QQ / 群号", "范围", "操作类型", "封禁原因", "操作者", "时间"]);
  const search = screen.getByRole("searchbox", { name: "搜索黑名单操作记录" });
  fireEvent.change(search, { target: { value: "广告" } });
  await waitFor(() => expect(api.rows).toHaveBeenCalledWith(expect.objectContaining({ q: "广告", offset: 0 })));
  api.rows.mockImplementation(async ({ table }) => ({ table, limit: 12, offset: 0, total: 1, rows: [banAudit] }));
  fireEvent.change(search, { target: { value: "旧版测试" } });
  expect((await screen.findByRole("alert")).textContent).toContain("当前 Bot 不支持跨页搜索");
  expect(screen.queryByText("推广广告")).toBeNull();
});

it("uses separate plugin ACL and updates only the selected plugin's restriction", async () => {
  show("/blacklist?tab=plugins&plugin=draw");
  await screen.findByText("67890");
  expect(screen.getByText("1 条", { exact: true })).toBeTruthy();
  fireEvent.change(screen.getByRole("searchbox", { name: "搜索插件限制" }), { target: { value: "12345" } });
  expect(screen.getByText("没有匹配的 QQ")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "清除筛选" }));
  expect(screen.getByText("67890")).toBeTruthy();
  expect(within(screen.getByRole("table", { name: "插件限制" })).getAllByRole("columnheader").map(node => node.textContent?.trim()))
    .toEqual(["QQ 号", "操作"]);
  fireEvent.click(screen.getByRole("button", { name: "解除限制" }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "确认解除" }));
  await waitFor(() => expect(api.putGovernance).toHaveBeenCalledWith("draw", { blocked_user_ids: [] }));
  expect(api.putGroup).not.toHaveBeenCalled();
  expect(api.putUser).not.toHaveBeenCalled();
  expect(api.rows).not.toHaveBeenCalled();
});

it("edits the real welcome plugin rule and leaves the hard-coded rage rule read-only", async () => {
  show("/blacklist?tab=rules");
  const toggle = await screen.findByRole("checkbox", { name: "被踢出群时自动拉黑" });
  fireEvent.click(toggle);
  await waitFor(() => expect(api.putConfig).toHaveBeenCalledWith("greeting", { enable_kick_ban: false }));
  expect(screen.getByText("内置规则")).toBeTruthy();
  expect(screen.getAllByRole("checkbox")).toHaveLength(1);
});
