// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import DatabasePage from "./DatabasePage";
import type { DbTableRowsData } from "@/api/pallasTypes";

const mocks = vi.hoisted(() => ({
  userRecords: vi.fn(async () => []),
  deleteUser: vi.fn(),
  rows: vi.fn<(params: { table: string; offset?: number; limit?: number; q?: string }) => Promise<DbTableRowsData>>(),
}));
vi.mock("@/api/fullConsole", async (original) => ({
  ...await original<typeof import("@/api/fullConsole")>(),
  fetchDbOverview: async () => ({ backend: "sqlite", tables: [
    { table: "group_config", count: 24 },
    { table: "user_config", count: 18 },
    { table: "blacklist_audit", count: 30 },
    { table: "message", count: 200 },
  ] }),
  fetchDbTables: async () => ({ backend: "sqlite", tables: [
    { name: "group_config", count: 24, browseable: true },
    { name: "user_config", count: 18, browseable: true },
    { name: "blacklist_audit", count: 30, browseable: true },
    { name: "message", count: 200, browseable: false },
  ] }),
  fetchDbStorage: async () => null,
  fetchDbHealth: async () => ({ backend: "sqlite", status: "healthy" }),
  fetchPlugins: async () => [],
  fetchGroupConfigs: async () => [],
  fetchUserConfigs: mocks.userRecords,
  deleteUserConfig: mocks.deleteUser,
  fetchDbTableRows: mocks.rows,
}));
vi.mock("@/components/DatabaseBackendPanel", () => ({ default: () => null }));
vi.mock("@/components/DatabaseMigratePanel", () => ({ default: () => null }));
vi.mock("@/features/databaseLifecycle/DatabaseLifecyclePanel", () => ({ default: () => null }));
vi.mock("@/components/social/GroupSocialConfigModal", () => ({ default: () => null }));

function CurrentPath() {
  const location = useLocation();
  return <output aria-label="当前位置">{location.pathname}{location.search}{location.hash}</output>;
}

function show(path = "/database") {
  const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={query}>
    <MemoryRouter initialEntries={[path]}><DatabasePage /><CurrentPath /></MemoryRouter>
  </QueryClientProvider>);
}

function response(params: { table: string; offset?: number; limit?: number; q?: string }, query = params.q ?? "") {
  return { table: params.table, offset: params.offset ?? 0, limit: params.limit ?? 50, total: query ? 1 : 30,
    rows: [params.table === "user_config" ? { user_id: 54321 } : { group_id: query ? 67890 : 12345 }], query };
}

beforeEach(() => {
  mocks.rows.mockReset();
  mocks.userRecords.mockClear();
  mocks.deleteUser.mockClear();
  mocks.rows.mockImplementation(async params => response(params));
});
afterEach(cleanup);

it("defaults to storage overview, filters even overview-only objects, and clears the filter", async () => {
  show();
  await screen.findByRole("searchbox", { name: "搜索存储对象" });
  await waitFor(() => expect(screen.getAllByText("message").length).toBeGreaterThan(0));
  fireEvent.change(screen.getByRole("searchbox", { name: "搜索存储对象" }), { target: { value: "message" } });
  expect(screen.queryByText("group_config")).toBeNull();
  expect(screen.getAllByText("message").length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole("button", { name: "清除搜索" }));
  expect(screen.getAllByText("group_config").length).toBeGreaterThan(0);
  fireEvent.change(screen.getByRole("searchbox", { name: "搜索存储对象" }), { target: { value: "missing_table" } });
  expect(screen.getByText("没有匹配的存储对象")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "清除筛选" }));
  expect(screen.getAllByText("group_config").length).toBeGreaterThan(0);
});

it("uses a server-wide query before pagination, rejects unsupported legacy responses, and clears back to the table", async () => {
  show();
  await waitFor(() => expect(screen.getAllByText("group_config").length).toBeGreaterThan(0));
  const row = screen.getAllByText("group_config")[0].closest("tr")!;
  fireEvent.click(row.querySelector("button")!);
  await waitFor(() => expect(mocks.rows).toHaveBeenCalledWith(expect.objectContaining({ table: "group_config", offset: 0 })));
  const search = await screen.findByRole("searchbox", { name: "搜索表记录" });
  fireEvent.change(search, { target: { value: "67890" } });
  await waitFor(() => expect(mocks.rows).toHaveBeenCalledWith(expect.objectContaining({ table: "group_config", offset: 0, q: "67890" })));
  await waitFor(() => expect(screen.getAllByText("67890").length).toBeGreaterThan(0));
  expect(screen.queryByText("12345")).toBeNull();
  expect(screen.getByText("匹配 1 条")).toBeTruthy();

  mocks.rows.mockImplementation(async params => {
    const data = response(params, "");
    return { ...data, query: undefined };
  });
  fireEvent.change(search, { target: { value: "旧版" } });
  expect(await screen.findByText("当前 Bot 不支持跨页搜索，请更新 Bot，或清空搜索查看记录")).toBeTruthy();
  expect(screen.queryByText("12345")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "清除搜索" }));
  await waitFor(() => expect(screen.getAllByText("12345").length).toBeGreaterThan(0));
});

it("retains audit storage accounting without a second record browser", async () => {
  show();
  const rawName = await screen.findAllByText("blacklist_audit");
  const row = rawName.find(node => node.closest("tr"))!.closest("tr")!;
  expect(within(row).getByText("黑名单审计")).toBeTruthy();
  expect(within(row).getByText("30")).toBeTruthy();
  expect(within(row).queryByRole("button", { name: "只读" })).toBeNull();
  fireEvent.click(screen.getByRole("combobox", { name: "存储视图" }));
  await screen.findByRole("option", { name: "group_config" });
  expect(screen.queryByRole("option", { name: "黑名单审计" })).toBeNull();
  expect(mocks.rows).not.toHaveBeenCalled();
});

it("retires the friend config tab and redirects legacy bookmarks to read-only user storage", async () => {
  show("/database#db-user-configs");
  await waitFor(() => expect(mocks.rows).toHaveBeenCalledWith(expect.objectContaining({ table: "user_config" })));
  expect(screen.getByLabelText("当前位置").textContent).toBe("/database?table=user_config#db-tables");
  expect(screen.queryByRole("button", { name: "好友配置" })).toBeNull();
  expect((await screen.findAllByText("54321")).length).toBeGreaterThan(0);
  expect(screen.queryByRole("button", { name: "删除" })).toBeNull();
  expect(mocks.userRecords).not.toHaveBeenCalled();
  expect(mocks.deleteUser).not.toHaveBeenCalled();
});
