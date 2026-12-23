// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import McpServersCard from "@/components/ai/McpServersCard";

const api = vi.hoisted(() => ({
  fetchCommonConfig: vi.fn(),
  putCommonConfig: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("@/api/console", () => api);
vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: api.toast }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("shows the application result returned by the llm common-config API", async () => {
  const user = userEvent.setup();
  api.fetchCommonConfig.mockResolvedValue({
    fields: [
      { name: "mcp_servers", kind: "json", current: [] },
      { name: "llm_mcp_http_allowlist", kind: "string", current: "" },
    ],
  });
  api.putCommonConfig.mockResolvedValue({
    application: {
      saved: true,
      runtime_status: "unknown",
      message: "reload error with secret api_key=fixture-secret",
    },
  });

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <McpServersCard />
    </QueryClientProvider>,
  );
  await user.click(await screen.findByRole("button", { name: "添加服务器" }));
  await user.click(screen.getByRole("button", { name: "保存 MCP" }));

  await waitFor(() => expect(api.toast).toHaveBeenCalledWith("MCP 配置已保存", "ok"));
  expect(screen.queryByText("MCP 配置已保存")).toBeNull();
  expect(screen.queryByText(/fixture-secret/)).toBeNull();
  expect(api.toast).toHaveBeenCalledTimes(1);

  await user.type(screen.getByLabelText("HTTP / SSE 允许地址前缀"), "http://example.invalid");
  expect(screen.queryByText(/运行状态未知/)).toBeNull();
});

it("clears MCP feedback when a refresh returns a newer saved config", async () => {
  const user = userEvent.setup();
  api.fetchCommonConfig.mockResolvedValue({
    fields: [
      { name: "mcp_servers", kind: "json", current: [] },
      { name: "llm_mcp_http_allowlist", kind: "string", current: "" },
    ],
  });
  api.putCommonConfig.mockResolvedValue({
    application: { saved: true, runtime_status: "restart_required" },
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <McpServersCard />
    </QueryClientProvider>,
  );
  await user.click(await screen.findByRole("button", { name: "添加服务器" }));
  await user.click(screen.getByRole("button", { name: "保存 MCP" }));
  expect(await screen.findByText("MCP 配置已保存，重启后生效")).toBeTruthy();

  api.fetchCommonConfig.mockResolvedValue({
    fields: [
      { name: "mcp_servers", kind: "json", current: [{ id: "remote", transport: "http", url: "https://example.invalid" }] },
      { name: "llm_mcp_http_allowlist", kind: "string", current: "https://example.invalid" },
    ],
  });
  await queryClient.invalidateQueries({ queryKey: ["common-config", "llm"] });
  await waitFor(() => expect(screen.queryByText("MCP 配置已保存，重启后生效")).toBeNull());
});


it("keeps older Bots compatible and never exposes a fake disable switch", async () => {
  api.fetchCommonConfig.mockResolvedValue({ fields: [
    { name: "mcp_servers", kind: "json", current: [{ id: "legacy", transport: "stdio", command: ["fixture"] }] },
    { name: "llm_mcp_http_allowlist", kind: "string", current: "" },
  ] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><McpServersCard policy={{ mcp: { servers: [{ id: "legacy" }] } }} /></QueryClientProvider>);
  expect(await screen.findByText("legacy")).toBeTruthy();
  expect(screen.queryByRole("checkbox", { name: "启用服务器：legacy" })).toBeNull();
});

it("disables and re-enables a server without removing its settings or writing before Save", async () => {
  const user = userEvent.setup();
  let current = [{ id: "remote", transport: "http", url: "https://example.invalid/mcp", enabled_tools: ["lookup"], enabled: true }];
  api.putCommonConfig.mockClear().mockImplementation(async (_section, payload) => {
    current = payload.mcp_servers;
    return { application: { saved: true, runtime_status: "applied" } };
  });
  api.fetchCommonConfig.mockImplementation(async () => ({ fields: [
    { name: "mcp_servers", kind: "json", current },
    { name: "llm_mcp_http_allowlist", kind: "string", current: "https://example.invalid" },
  ] }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><McpServersCard policy={{ mcp: { server_toggle_supported: true, servers: current } }} /></QueryClientProvider>);
  const toggle = await screen.findByRole("checkbox", { name: "启用服务器：remote" });
  expect((toggle as HTMLInputElement).checked).toBe(true);
  await user.click(toggle);
  expect(screen.getByText("待停用")).toBeTruthy();
  expect(api.putCommonConfig).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "保存 MCP" }));
  await waitFor(() => expect(api.putCommonConfig).toHaveBeenCalledWith("llm", {
    mcp_servers: [{ id: "remote", enabled: false, transport: "http", command: [], url: "https://example.invalid/mcp", enabled_tools: ["lookup"] }],
    llm_mcp_http_allowlist: "https://example.invalid",
  }));
  expect(await screen.findByText("已停用")).toBeTruthy();
  await user.click(toggle);
  expect(screen.getByText("待启用")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "保存 MCP" }));
  await waitFor(() => expect(api.putCommonConfig).toHaveBeenCalledTimes(2));
  expect(current[0].enabled).toBe(true);
  expect(current[0].enabled_tools).toEqual(["lookup"]);
});
