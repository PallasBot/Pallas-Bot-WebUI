// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import AiToolsWorkspace from "./AiToolsWorkspace";

const api = vi.hoisted(() => ({ fetchCommonConfig: vi.fn(), putCommonConfig: vi.fn() }));
vi.mock("@/api/console", () => api);
vi.mock("@/hooks/useBotFavorites", () => ({ useBotFavorites: () => ({ favorites: new Set(), toggleFavorite: vi.fn() }) }));
vi.mock("@/components/ai/LlmToolsTable", () => ({
  default: () => <p>目录</p>,
  IntentPreviewBox: () => <p>预览</p>,
}));
vi.mock("@/components/ai/McpServersCard", () => ({ default: () => <p>MCP</p> }));
vi.mock("@/pages/ai/sections/AiSearchSettings", () => ({ default: () => <p>搜索设置</p> }));

afterEach(cleanup);
it("retains the same policy draft during a tab change and only writes the changed field", async () => {
  let current = false;
  api.fetchCommonConfig.mockImplementation(async () => ({
    fields: [
      { name: "policy", label: "测试策略", kind: "bool", current },
      { name: "unrelated", label: "其他表单", kind: "bool", current: true },
    ],
    llm_ui: { panels: [{ id: "tools", title: "工具策略", field_names: ["policy"] }] },
  }));
  api.putCommonConfig.mockImplementation(async (_section: string, values: { policy: boolean }) => {
    current = values.policy;
    return {};
  });
  const user = userEvent.setup();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/ai/config/tools?panel=policy"]}>
    <AiToolsWorkspace loading={false} error={null} />
  </MemoryRouter></QueryClientProvider>);
  const toggle = await screen.findByRole("checkbox", { name: "测试策略" });
  await user.click(toggle);
  expect((toggle as HTMLInputElement).checked).toBe(true);
  await user.click(screen.getByRole("tab", { name: "MCP 服务器" }));
  await user.click(screen.getByRole("tab", { name: "调用规则" }));
  expect((screen.getByRole("checkbox", { name: "测试策略" }) as HTMLInputElement).checked).toBe(true);
  expect(api.putCommonConfig).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(api.putCommonConfig).toHaveBeenCalledExactlyOnceWith("llm", { policy: true }));
});
