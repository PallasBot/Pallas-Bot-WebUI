// @vitest-environment jsdom
import { cleanup, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import LlmToolsTable from "./LlmToolsTable";

const api = vi.hoisted(() => ({ patch: vi.fn(), toast: vi.fn() }));
vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: api.toast }));
vi.mock("@/api/console", () => ({ patchLlmToolOverride: api.patch, previewLlmToolIntent: vi.fn() }));

const items = [
  { name: "chat.summary", description: "概括近期会话", source: "builtin", eligible: true,
    domains: ["chat"], hints: ["概括"], effective_hints: ["概括"], visibility: "deferred", declared_visibility: "deferred",
    parameters: { type: "object", properties: { limit: { type: "number" } } } },
  { name: "plugin.guide", description: "插件帮助", source: "plugin_command", eligible: false,
    disabled_reason: "blacklisted", plugin_name: "guide", override: { description: "定制说明", hints: ["攻略"], visibility: "visible", disabled: true } },
];

beforeEach(() => { api.patch.mockReset().mockResolvedValue({}); });
afterEach(cleanup);

function mount() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={queryClient}><LlmToolsTable items={items} /></QueryClientProvider>);
  return userEvent.setup();
}

it("searches by name, description or trigger and opens a keyboard-accessible detail", async () => {
  const user = mount();
  await user.type(screen.getByRole("searchbox", { name: "搜索工具" }), "概括");
  expect(screen.queryByRole("button", { name: "工具详情：plugin.guide" })).toBeNull();
  const trigger = screen.getByRole("button", { name: "工具详情：chat.summary" });
  await user.click(trigger);
  const dialog = await screen.findByRole("dialog", { name: "工具详情" });
  expect(within(dialog).getByText("概括近期会话")).not.toBeNull();
  expect(within(dialog).getByText("调用参数（只读）")).not.toBeNull();
  expect(within(dialog).getByText(/"limit"/)).not.toBeNull();
  expect((within(dialog).getByRole("button", { name: "保存设置" }) as HTMLButtonElement).disabled).toBe(true);
  await user.click(within(dialog).getByRole("button", { name: "返回" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.patch).not.toHaveBeenCalled();
});

it("patches only changed settings without freezing inherited defaults", async () => {
  const user = mount();
  await user.click(screen.getByRole("button", { name: "工具详情：chat.summary" }));
  const dialog = screen.getByRole("dialog");
  await user.type(within(dialog).getByRole("textbox", { name: "自定义说明" }), "新的说明");
  await user.click(within(dialog).getByRole("button", { name: "保存设置" }));
  await waitFor(() => expect(api.patch).toHaveBeenCalledWith("chat.summary", { description: "新的说明" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.toast).toHaveBeenCalledWith("工具设置已保存", "ok");
});

it("resets overrides only after saving and leaves policy constraints untouched", async () => {
  const user = mount();
  await user.click(screen.getByRole("button", { name: "工具详情：plugin.guide" }));
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText("黑名单")).not.toBeNull();
  await user.click(within(dialog).getByRole("button", { name: "恢复默认" }));
  expect(api.patch).not.toHaveBeenCalled();
  await user.click(within(dialog).getByRole("button", { name: "保存设置" }));
  await waitFor(() => expect(api.patch).toHaveBeenCalledWith("plugin.guide", {
    description: null, hints: null, visibility: null, disabled: null,
  }));
});

it("keeps the draft when saving fails and confirms before discarding", async () => {
  api.patch.mockRejectedValueOnce(new Error("模拟保存失败"));
  const user = mount();
  await user.click(screen.getByRole("button", { name: "工具详情：chat.summary" }));
  const dialog = screen.getByRole("dialog");
  const input = within(dialog).getByRole("textbox", { name: "触发词" });
  await user.type(input, "总结");
  await user.click(within(dialog).getByRole("button", { name: "保存设置" }));
  expect(await within(dialog).findByRole("alert")).not.toBeNull();
  expect((input as HTMLTextAreaElement).value).toBe("总结");
  await user.click(within(dialog).getByRole("button", { name: "取消" }));
  const discard = await screen.findByRole("alertdialog");
  await user.click(within(discard).getByRole("button", { name: "取消" }));
  expect((input as HTMLTextAreaElement).value).toBe("总结");
  await user.click(within(dialog).getByRole("button", { name: "取消" }));
  await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "放弃草稿" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});


it("leads an empty MCP source to management without changing any tool", async () => {
  const manage = vi.fn();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={queryClient}><LlmToolsTable items={items} onManageMcp={manage} /></QueryClientProvider>);
  const user = userEvent.setup();
  await user.click(screen.getByRole("tab", { name: "MCP" }));
  expect(screen.getByText("该来源暂无工具")).not.toBeNull();
  await user.click(screen.getByRole("button", { name: "管理 MCP 服务器" }));
  expect(manage).toHaveBeenCalledOnce();
  expect(api.patch).not.toHaveBeenCalled();
  await user.type(screen.getByRole("searchbox", { name: "搜索工具" }), "无匹配");
  expect(screen.queryByRole("button", { name: "管理 MCP 服务器" })).toBeNull();
});
