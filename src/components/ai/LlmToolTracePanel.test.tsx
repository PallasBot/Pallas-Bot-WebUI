// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import LlmToolTracePanel from "./LlmToolTracePanel";

afterEach(cleanup);

it("keeps round order and explains a retry without marking legacy calls successful", () => {
  render(<QueryClientProvider client={new QueryClient()}>
    <LlmToolTracePanel agentTrace={{ rounds: [
      { round: 1, calls: [{ tool: "web.fetch", ok: false, error: "tool_timeout", retry_count: 1 }] },
      { round: 3, tool_calls: ["memory.search"] },
    ] }} />
  </QueryClientProvider>);
  expect(screen.getAllByRole("heading").map(node => node.textContent)).toEqual(["第 1 轮", "第 3 轮"]);
  expect(screen.getByText(/工具超时/)).toBeTruthy();
  expect(screen.getByText("重试 1 次")).toBeTruthy();
  expect(screen.queryByText("成功")).toBeNull();
});

it("explains suppressed retries and missing evidence", () => {
  render(<QueryClientProvider client={new QueryClient()}>
    <LlmToolTracePanel agentTrace={{ rounds: [{ calls: [
      { tool: "web.fetch", ok: false, retry_skipped: "recent_failures" },
      { tool: "web.search", ok: false, retry_skipped: "rate_limited" },
      { tool: "agent.delegate", ok: false, error: "no_evidence" },
    ] }] }} />
  </QueryClientProvider>);
  expect(screen.getByText(/近期重试连续失败/)).toBeTruthy();
  expect(screen.getByText(/服务限流/)).toBeTruthy();
  expect(screen.getByText(/未找到可用依据/)).toBeTruthy();
});

it("shows stage-only traces with their own latency", () => {
  render(<QueryClientProvider client={new QueryClient()}>
    <LlmToolTracePanel agentTrace={{ stages: [{ stage: "retrieve", latency_ms: 123, tool_calls: [{tool: "memory.search"}] }] }} />
  </QueryClientProvider>);
  expect(screen.getByText(/123 ms/)).toBeTruthy();
  expect(screen.getByText("memory.search")).toBeTruthy();
});
