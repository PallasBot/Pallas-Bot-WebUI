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

afterEach(cleanup);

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

  expect(await screen.findByText("MCP 配置已保存，运行状态未知")).toBeTruthy();
  expect(screen.queryByText(/fixture-secret/)).toBeNull();
  expect(api.toast).toHaveBeenCalledWith("MCP 配置已保存，运行状态未知", "ok");

  await user.type(screen.getByLabelText("HTTP / SSE 允许地址前缀"), "http://example.invalid");
  expect(screen.queryByText("MCP 配置已保存，运行状态未知")).toBeNull();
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
    application: { saved: true, runtime_status: "unknown" },
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <McpServersCard />
    </QueryClientProvider>,
  );
  await user.click(await screen.findByRole("button", { name: "添加服务器" }));
  await user.click(screen.getByRole("button", { name: "保存 MCP" }));
  expect(await screen.findByText("MCP 配置已保存，运行状态未知")).toBeTruthy();

  api.fetchCommonConfig.mockResolvedValue({
    fields: [
      { name: "mcp_servers", kind: "json", current: [{ id: "remote", transport: "http", url: "https://example.invalid" }] },
      { name: "llm_mcp_http_allowlist", kind: "string", current: "https://example.invalid" },
    ],
  });
  await queryClient.invalidateQueries({ queryKey: ["common-config", "llm"] });
  await waitFor(() => expect(screen.queryByText("MCP 配置已保存，运行状态未知")).toBeNull());
});
